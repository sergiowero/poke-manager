using PKHeX.Core;
using PokeManager.Core.Localization;

namespace PokeManager.Core;

/// <summary>Localized PKHeX string tables. Only Spanish and English are supported.</summary>
public static class GameStringsProvider
{
    public const string DefaultLanguage = Texts.DefaultLanguage;

    public static GameStrings English => GameInfo.GetStrings("en");

    public static GameStrings Get(string? language) => GameInfo.GetStrings(Normalize(language));

    /// <summary>The language when it is "es" or "en", otherwise Spanish.</summary>
    public static string Normalize(string? language) => Texts.Normalize(language);

    /// <summary>The supported language that is not <paramref name="language"/>.</summary>
    public static string Secondary(string? language) => Texts.Secondary(language);

    public static string GetGameName(GameVersion version, string? language)
    {
        var list = Get(language).gamelist;
        var index = (int)version;
        return index >= 0 && index < list.Length && !string.IsNullOrWhiteSpace(list[index])
            ? list[index]
            : version.ToString();
    }

    /// <summary>
    /// Name shown for moves and items: «{active language} ({other language})», or a single name when both are the same.
    /// </summary>
    public static string Bilingual(string active, string secondary)
    {
        if (string.IsNullOrWhiteSpace(secondary) || string.Equals(active, secondary, StringComparison.Ordinal))
            return active;
        if (string.IsNullOrWhiteSpace(active))
            return secondary;
        return $"{active} ({secondary})";
    }

    /// <summary>The bilingual name of entry <paramref name="index"/> of a PKHeX name list (move list, item list).</summary>
    public static string Bilingual(string[] activeList, string[] secondaryList, int index) =>
        Bilingual(At(activeList, index), At(secondaryList, index));

    private static string At(string[] list, int index) => index >= 0 && index < list.Length ? list[index] : "";
}
