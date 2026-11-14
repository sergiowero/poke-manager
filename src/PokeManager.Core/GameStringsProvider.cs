using PKHeX.Core;

namespace PokeManager.Core;

/// <summary>Localized PKHeX string tables, with English always available for building slugs.</summary>
public static class GameStringsProvider
{
    public const string DefaultLanguage = "es";

    public static GameStrings English => GameInfo.GetStrings("en");

    public static GameStrings Get(string? language) => GameInfo.GetStrings(Normalize(language));

    public static string Normalize(string? language) =>
        !string.IsNullOrWhiteSpace(language) && GameLanguage.IsLanguageValid(language) ? language : DefaultLanguage;

    public static string GetGameName(GameVersion version, string? language)
    {
        var list = Get(language).gamelist;
        var index = (int)version;
        return index >= 0 && index < list.Length && !string.IsNullOrWhiteSpace(list[index])
            ? list[index]
            : version.ToString();
    }
}
