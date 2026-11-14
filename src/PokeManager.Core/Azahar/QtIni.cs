using System.Text;

namespace PokeManager.Core.Azahar;

/// <summary>
/// Minimal reader/writer for Qt's INI format as used by Azahar's qt-config.ini.
/// Keeps unknown lines and ordering intact so the emulator's config survives a round trip.
/// </summary>
public sealed class QtIni
{
    private readonly List<string> _lines;

    private QtIni(List<string> lines) => _lines = lines;

    public static QtIni Empty => new([]);

    public static QtIni Load(string path) => new([.. File.ReadAllLines(path)]);

    public static QtIni Parse(string text) =>
        new([.. text.Split('\n').Select(l => l.TrimEnd('\r'))]);

    public void Save(string path)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllLines(path, _lines, new UTF8Encoding(false));
    }

    public override string ToString() => string.Join('\n', _lines);

    public string? Get(string section, string key)
    {
        var index = FindKey(section, key, out _);
        if (index < 0)
            return null;
        var raw = _lines[index][(_lines[index].IndexOf('=') + 1)..];
        return Unescape(raw);
    }

    public bool GetBool(string section, string key) =>
        string.Equals(Get(section, key), "true", StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// Sets a value. Azahar ignores a stored value while its sibling "key\default" flag is true,
    /// so that flag is switched off as well.
    /// </summary>
    public void Set(string section, string key, string value)
    {
        SetRaw(section, key, Escape(value));
        if (FindKey(section, key + @"\default", out _) >= 0)
            SetRaw(section, key + @"\default", "false");
    }

    private void SetRaw(string section, string key, string rawValue)
    {
        var index = FindKey(section, key, out var sectionEnd);
        var line = $"{key}={rawValue}";
        if (index >= 0)
        {
            _lines[index] = line;
            return;
        }
        if (sectionEnd < 0)
        {
            if (_lines.Count > 0 && _lines[^1].Length > 0)
                _lines.Add("");
            _lines.Add($"[{section}]");
            _lines.Add(line);
            return;
        }
        _lines.Insert(sectionEnd, line);
    }

    /// <summary>Returns the line index of a key, and where a new key of that section would be inserted.</summary>
    private int FindKey(string section, string key, out int sectionEnd)
    {
        sectionEnd = -1;
        var inSection = false;
        var lastContent = -1;
        for (var i = 0; i < _lines.Count; i++)
        {
            var line = _lines[i].Trim();
            if (line.StartsWith('[') && line.EndsWith(']'))
            {
                if (inSection)
                    break;
                inSection = string.Equals(line[1..^1], section, StringComparison.Ordinal);
                if (inSection)
                    lastContent = i;
                continue;
            }
            if (!inSection || line.Length == 0)
                continue;
            lastContent = i;
            var eq = line.IndexOf('=');
            if (eq > 0 && string.Equals(line[..eq], key, StringComparison.Ordinal))
            {
                sectionEnd = i + 1;
                return i;
            }
        }
        if (lastContent >= 0)
            sectionEnd = lastContent + 1;
        return -1;
    }

    private static string Unescape(string raw)
    {
        raw = raw.Trim();
        if (raw.Length >= 2 && raw[0] == '"' && raw[^1] == '"')
            raw = raw[1..^1];
        var sb = new StringBuilder(raw.Length);
        for (var i = 0; i < raw.Length; i++)
        {
            if (raw[i] == '\\' && i + 1 < raw.Length)
            {
                i++;
                sb.Append(raw[i] switch { 'n' => '\n', 't' => '\t', var c => c });
            }
            else
            {
                sb.Append(raw[i]);
            }
        }
        return sb.ToString();
    }

    private static string Escape(string value) => value.Replace(@"\", @"\\");
}
