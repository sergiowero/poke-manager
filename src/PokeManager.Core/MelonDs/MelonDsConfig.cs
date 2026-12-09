using System.Globalization;
using System.Text;

namespace PokeManager.Core.MelonDs;

/// <summary>
/// The few settings Poke Manager needs from melonDS's configuration: where it keeps saves and which ROMs it opened.
/// Reads <c>melonDS.toml</c> (1.0 and later) and the legacy <c>melonDS.ini</c> (0.9.x). Only flat keys, tables and arrays
/// of strings are understood, which is all those settings use; anything else is skipped.
/// </summary>
public sealed record MelonDsConfig(string? SaveFilePath, string? LastRomFolder, IReadOnlyList<string> RecentRoms)
{
    public static readonly MelonDsConfig Empty = new(null, null, []);

    public static MelonDsConfig Load(string path)
    {
        try
        {
            var text = File.ReadAllText(path);
            return path.EndsWith(".ini", StringComparison.OrdinalIgnoreCase) ? ParseIni(text) : ParseToml(text);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return Empty;
        }
    }

    /// <summary>0.9.x: <c>KEY=value</c> lines, recent ROMs as <c>RecentROM_0</c>…<c>RecentROM_9</c>.</summary>
    public static MelonDsConfig ParseIni(string text)
    {
        var values = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        foreach (var raw in text.Split('\n'))
        {
            var line = raw.Trim();
            var eq = line.IndexOf('=');
            if (eq > 0)
                values[line[..eq].Trim()] = line[(eq + 1)..].Trim();
        }
        var recent = Enumerable.Range(0, 10)
            .Select(i => values.GetValueOrDefault($"RecentROM_{i}"))
            .Where(v => !string.IsNullOrWhiteSpace(v))
            .Select(v => v!)
            .ToList();
        return new MelonDsConfig(NullIfEmpty(values.GetValueOrDefault("SaveFilePath")), NullIfEmpty(values.GetValueOrDefault("LastROMFolder")), recent);
    }

    /// <summary>
    /// 1.0+: <c>LastROMFolder</c> and the <c>RecentROM</c> array are global; <c>SaveFilePath</c> belongs to each instance
    /// (<c>[Instance0]</c>, the first window, which is the one a player uses).
    /// </summary>
    public static MelonDsConfig ParseToml(string text)
    {
        string? saveFilePath = null, lastRomFolder = null;
        var recent = new List<string>();
        var section = "";
        var reader = new TomlReader(text);
        while (reader.NextEntry(out var header, out var key, out var value))
        {
            if (header is not null)
            {
                section = header;
                continue;
            }
            switch (section, key)
            {
                case ("", "LastROMFolder") when value is string s:
                    lastRomFolder = NullIfEmpty(s);
                    break;
                case ("", "RecentROM") when value is List<string> list:
                    recent.AddRange(list.Where(v => !string.IsNullOrWhiteSpace(v)));
                    break;
                case ("Instance0", "SaveFilePath") when value is string s:
                    saveFilePath = NullIfEmpty(s);
                    break;
            }
        }
        return new MelonDsConfig(saveFilePath, lastRomFolder, recent);
    }

    private static string? NullIfEmpty(string? value) => string.IsNullOrWhiteSpace(value) ? null : value;

    /// <summary>A forgiving reader of the TOML subset melonDS writes.</summary>
    private sealed class TomlReader(string text)
    {
        private int _pos;

        /// <summary>Yields either a table header (<paramref name="header"/>) or a key with a string, a string list or null (other values).</summary>
        public bool NextEntry(out string? header, out string key, out object? value)
        {
            header = null;
            key = "";
            value = null;
            while (true)
            {
                SkipBlankAndComments();
                if (_pos >= text.Length)
                    return false;
                if (text[_pos] == '[')
                {
                    var end = text.IndexOf('\n', _pos);
                    var line = (end < 0 ? text[_pos..] : text[_pos..end]).Trim();
                    _pos = end < 0 ? text.Length : end + 1;
                    var hash = line.IndexOf('#');
                    if (hash >= 0)
                        line = line[..hash].Trim();
                    header = line.Trim('[', ']').Trim().Trim('"');
                    return true;
                }

                var keyEnd = text.IndexOf('=', _pos);
                var lineEnd = text.IndexOf('\n', _pos);
                if (keyEnd < 0 || (lineEnd >= 0 && lineEnd < keyEnd))
                {
                    _pos = lineEnd < 0 ? text.Length : lineEnd + 1; // not a key line
                    continue;
                }
                key = text[_pos..keyEnd].Trim().Trim('"');
                _pos = keyEnd + 1;
                SkipSpaces();
                value = ReadValue();
                SkipToLineEnd();
                return true;
            }
        }

        private object? ReadValue()
        {
            if (_pos >= text.Length)
                return null;
            var c = text[_pos];
            if (c is '"' or '\'')
                return ReadString();
            if (c == '[')
            {
                _pos++;
                var list = new List<string>();
                while (true)
                {
                    SkipBlankAndComments();
                    if (_pos >= text.Length)
                        return list;
                    if (text[_pos] == ']')
                    {
                        _pos++;
                        return list;
                    }
                    if (text[_pos] == ',')
                    {
                        _pos++;
                        continue;
                    }
                    if (text[_pos] is '"' or '\'')
                        list.Add(ReadString());
                    else
                        ReadBare();
                }
            }
            ReadBare();
            return null;
        }

        private string ReadString()
        {
            var quote = text[_pos];
            var multi = _pos + 2 < text.Length && text[_pos + 1] == quote && text[_pos + 2] == quote;
            _pos += multi ? 3 : 1;
            var sb = new StringBuilder();
            while (_pos < text.Length)
            {
                var c = text[_pos];
                if (c == quote && (!multi || (_pos + 2 < text.Length && text[_pos + 1] == quote && text[_pos + 2] == quote)))
                {
                    _pos += multi ? 3 : 1;
                    break;
                }
                if (c == '\\' && quote == '"' && _pos + 1 < text.Length)
                {
                    _pos++;
                    var e = text[_pos];
                    switch (e)
                    {
                        case 'n': sb.Append('\n'); break;
                        case 't': sb.Append('\t'); break;
                        case 'r': sb.Append('\r'); break;
                        case 'b': sb.Append('\b'); break;
                        case 'f': sb.Append('\f'); break;
                        case 'u' or 'U':
                            var len = e == 'u' ? 4 : 8;
                            if (_pos + len < text.Length
                                && int.TryParse(text.AsSpan(_pos + 1, len), NumberStyles.HexNumber, null, out var code))
                            {
                                sb.Append(char.ConvertFromUtf32(code));
                                _pos += len;
                            }
                            break;
                        default: sb.Append(e); break;
                    }
                    _pos++;
                    continue;
                }
                sb.Append(c);
                _pos++;
            }
            return sb.ToString();
        }

        private void ReadBare()
        {
            while (_pos < text.Length && text[_pos] is not (',' or ']' or '\n' or '#'))
                _pos++;
        }

        private void SkipSpaces()
        {
            while (_pos < text.Length && text[_pos] is ' ' or '\t')
                _pos++;
        }

        private void SkipBlankAndComments()
        {
            while (_pos < text.Length)
            {
                var c = text[_pos];
                if (char.IsWhiteSpace(c))
                    _pos++;
                else if (c == '#')
                    SkipToLineEnd();
                else
                    break;
            }
        }

        private void SkipToLineEnd()
        {
            var end = text.IndexOf('\n', _pos);
            _pos = end < 0 ? text.Length : end + 1;
        }
    }
}
