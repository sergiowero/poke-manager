using PokeManager.Core.Localization;

namespace PokeManager.Cli;

/// <summary>A wrong command line. The text comes from the catalog so it can be shown in the CLI language.</summary>
public sealed class UsageException(string key, params object?[] args) : LocalizedException(key, Texts.DefaultLanguage, args);

/// <summary>Splits a command line into positional words, "--name value" options and "--flag" switches.</summary>
public sealed class Arguments
{
    private readonly List<string> _positional = [];
    private readonly Dictionary<string, string?> _options = new(StringComparer.OrdinalIgnoreCase);
    private readonly HashSet<string> _used = new(StringComparer.OrdinalIgnoreCase);
    private int _next;

    public Arguments(IEnumerable<string> args, IReadOnlySet<string> flags)
    {
        var list = args.ToList();
        for (var i = 0; i < list.Count; i++)
        {
            var arg = list[i];
            if (!arg.StartsWith("--", StringComparison.Ordinal))
            {
                _positional.Add(arg);
                continue;
            }
            var name = arg[2..];
            var equals = name.IndexOf('=');
            if (equals >= 0)
            {
                _options[name[..equals]] = name[(equals + 1)..];
            }
            else if (flags.Contains(name))
            {
                _options[name] = null;
            }
            else
            {
                if (i + 1 >= list.Count)
                    throw new UsageException("cli.optionNeedsValue", name);
                _options[name] = list[++i];
            }
        }
    }

    /// <summary>Next positional word, or null when there are none left.</summary>
    public string? Next() => _next < _positional.Count ? _positional[_next++] : null;

    /// <summary>Next positional word; <paramref name="missingKey"/> is the catalog text used when it is absent.</summary>
    public string Require(string missingKey) => Next() ?? throw new UsageException(missingKey);

    public bool Flag(string name)
    {
        _used.Add(name);
        return _options.ContainsKey(name);
    }

    public string? Option(string name)
    {
        _used.Add(name);
        return _options.GetValueOrDefault(name);
    }

    public int IntOption(string name, int fallback)
    {
        var value = Option(name);
        if (value is null)
            return fallback;
        return int.TryParse(value, out var number) ? number : throw new UsageException("cli.mustBeNumber", name);
    }

    /// <summary>Fails on anything the command did not consume, so typos are not silently ignored.</summary>
    public void EnsureConsumed()
    {
        var unknown = _options.Keys.FirstOrDefault(k => !_used.Contains(k));
        if (unknown is not null)
            throw new UsageException("cli.unknownOption", unknown);
        if (_next < _positional.Count)
            throw new UsageException("cli.unexpectedArgument", _positional[_next]);
    }
}
