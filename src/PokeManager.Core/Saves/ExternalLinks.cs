using System.Globalization;
using System.Text;
using PKHeX.Core;

namespace PokeManager.Core.Saves;

/// <summary>Turns English game names into the URL slugs used by Dittobase, PokeAPI and Pokémon Showdown.</summary>
public static class Slugs
{
    /// <summary>"Mr. Mime" → "mr-mime", "Nidoran♀" → "nidoran-f", "Flabébé" → "flabebe", "Type: Null" → "type-null".</summary>
    public static string Hyphenated(string name)
    {
        var sb = new StringBuilder(name.Length + 2);
        foreach (var c in name.Normalize(NormalizationForm.FormD))
        {
            switch (c)
            {
                case '♀': Append(sb, "-f"); break;
                case '♂': Append(sb, "-m"); break;
                case ' ' or '-' or '_': Append(sb, "-"); break;
                default:
                    if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark)
                        break;
                    if (char.IsAsciiLetterOrDigit(c))
                        sb.Append(char.ToLowerInvariant(c));
                    break;
            }
        }
        return sb.ToString().Trim('-');

        static void Append(StringBuilder sb, string text)
        {
            if (sb.Length > 0 && sb[^1] == '-' && text[0] == '-')
                text = text[1..];
            sb.Append(text);
        }
    }

    /// <summary>"Mr. Mime" → "mrmime", "Nidoran♀" → "nidoranf". Showdown ids keep only letters and digits.</summary>
    public static string Compact(string name) => Hyphenated(name).Replace("-", "");
}

/// <summary>Builds help links to www.dittobase.com for the game a save belongs to.</summary>
public static class DittobaseLinks
{
    public const string BaseUrl = "https://www.dittobase.com";

    /// <summary>Game section of the site for a save's version, or null to use the general (all games) pages.</summary>
    public static string? GetGameSegment(GameVersion version) => version switch
    {
        GameVersion.RD or GameVersion.GN or GameVersion.BU or GameVersion.RB or GameVersion.RBY => "red-blue",
        GameVersion.YW => "yellow",
        GameVersion.GD or GameVersion.SI or GameVersion.GS or GameVersion.GSC => "gold-silver",
        GameVersion.C => "crystal",
        GameVersion.B or GameVersion.W or GameVersion.BW => "black-white",
        GameVersion.B2 or GameVersion.W2 or GameVersion.B2W2 => "black-2-white-2",
        GameVersion.X or GameVersion.Y or GameVersion.XY => "x-y",
        GameVersion.OR or GameVersion.AS or GameVersion.ORAS => "omega-ruby-alpha-sapphire",
        GameVersion.SN or GameVersion.MN or GameVersion.SM => "sun-moon",
        GameVersion.US or GameVersion.UM or GameVersion.USUM => "ultra-sun-ultra-moon",
        _ => null,
    };

    public static string Pokemon(GameVersion version, ushort species, byte form, EntityContext context) =>
        Build(version, "pokedex", PokemonSlug(species, form, context));

    public static string Move(GameVersion version, ushort move) =>
        Build(version, "moves", Slugs.Hyphenated(Name(GameStringsProvider.English.movelist, move)));

    public static string Item(GameVersion version, int item) =>
        Build(version, "items", Slugs.Hyphenated(Name(GameStringsProvider.English.itemlist, item)));

    public static string Ability(GameVersion version, int ability) =>
        Build(version, "abilities", Slugs.Hyphenated(Name(GameStringsProvider.English.abilitylist, ability)));

    /// <summary>Species slug, plus the form for the variants Dittobase gives their own page (regional and Mega forms).</summary>
    public static string PokemonSlug(ushort species, byte form, EntityContext context)
    {
        var strings = GameStringsProvider.English;
        var slug = Slugs.Hyphenated(Name(strings.specieslist, species));
        if (form == 0)
            return slug;

        var formName = ShowdownParsing.GetStringFromForm(form, strings, species, context);
        var formSlug = Slugs.Hyphenated(formName);
        return formSlug is "alola" or "galar" or "hisui" or "paldea" or "mega" or "mega-x" or "mega-y"
            ? $"{slug}-{formSlug}"
            : slug;
    }

    private static string Build(GameVersion version, string section, string slug)
    {
        var game = GetGameSegment(version);
        return game is null
            ? $"{BaseUrl}/{section}/{slug}"
            : $"{BaseUrl}/{game}/{section}/{slug}";
    }

    private static string Name(string[] list, int index) =>
        index >= 0 && index < list.Length ? list[index] : "";
}

/// <summary>Remote image locations for Pokémon and item sprites (downloaded once and cached by the server).</summary>
public static class SpriteSources
{
    private const string Showdown = "https://play.pokemonshowdown.com/sprites";
    private const string PokeApiItems = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/items";

    /// <summary>File-name-safe key for a Pokémon sprite, e.g. "vulpix-alola" or "shiny/charizard-megax".</summary>
    public static string PokemonKey(ushort species, byte form, bool shiny, bool egg, EntityContext context)
    {
        if (egg)
            return "egg";
        var strings = GameStringsProvider.English;
        if (species == 0 || species >= strings.specieslist.Length)
            return "unknown";

        var id = Slugs.Compact(strings.specieslist[species]);
        if (form != 0 && !UsesBaseSprite(species))
        {
            var formName = ShowdownParsing.GetStringFromForm(form, strings, species, context);
            var formId = Slugs.Compact(formName);
            if (formId.Length > 0)
                id = $"{id}-{formId}";
            if (FormAliases.TryGetValue(id, out var alias))
                id = alias;
        }
        return shiny ? $"shiny/{id}" : id;
    }

    /// <summary>Species whose every form (Scatterbug/Spewpa patterns, Mothim cloaks) shares the base sprite on Showdown.</summary>
    private static bool UsesBaseSprite(ushort species) => species is 664 or 665 or 414;

    /// <summary>Generated keys with no file on Showdown, mapped to the key Showdown does have for that form.</summary>
    private static readonly Dictionary<string, string> FormAliases = new(StringComparer.Ordinal)
    {
        ["gumshoos-totem"] = "gumshoos",
        ["vikavolt-totem"] = "vikavolt",
        ["ribombee-totem"] = "ribombee",
        ["araquanid-totem"] = "araquanid",
        ["lurantis-totem"] = "lurantis",
        ["salazzle-totem"] = "salazzle",
        ["togedemaru-totem"] = "togedemaru",
        ["kommoo-totem"] = "kommoo",
        ["raticate-alolatotem"] = "raticate-alola",
        ["marowak-alolatotem"] = "marowak-alola",
        ["mimikyu-totem"] = "mimikyu",
        ["genesect-water"] = "genesect-douse",
        ["genesect-electric"] = "genesect-shock",
        ["genesect-fire"] = "genesect-burn",
        ["genesect-ice"] = "genesect-chill",
        ["xerneas-active"] = "xerneas",
        ["vivillon-meadow"] = "vivillon",
        ["minior-red"] = "minior",
    };

    /// <summary>The key of the species without its form ("shiny/foo-bar" gives "shiny/foo"), or null when the key has no form.</summary>
    public static string? BaseSpeciesKey(string key)
    {
        var prefixLength = key.StartsWith("shiny/", StringComparison.Ordinal) ? "shiny/".Length : 0;
        var dash = key.IndexOf('-', prefixLength);
        return dash > prefixLength ? key[..dash] : null;
    }

    /// <summary>
    /// Where a Pokémon sprite is downloaded from: the Gen 5 pixel sprite, or with <paramref name="hd"/> the Pokémon HOME
    /// render (192×192), which Showdown serves under the same keys.
    /// </summary>
    public static string PokemonUrl(string key, bool hd = false)
    {
        var shiny = key.StartsWith("shiny/", StringComparison.Ordinal);
        var folder = (hd ? "home" : "gen5") + (shiny ? "-shiny" : "");
        return $"{Showdown}/{folder}/{(shiny ? key["shiny/".Length..] : key)}.png";
    }

    /// <summary>File-name-safe key for an item icon, e.g. "master-ball", "tm-normal" or "normalium-z--bag".</summary>
    public static string ItemKey(int item)
    {
        var list = GameStringsProvider.English.itemlist;
        if (item <= 0 || item >= list.Length || string.IsNullOrWhiteSpace(list[item]))
            return "unknown";

        var slug = Slugs.Hyphenated(list[item]);
        if (IsMachine(slug, "tm") || IsMachine(slug, "hm") || IsMachine(slug, "tr"))
            return slug[..2] + "-normal";
        if (slug.EndsWith("-z", StringComparison.Ordinal) && slug.Contains("ium"))
            return slug + "--bag";
        return slug;
    }

    public static string ItemUrl(string key) => $"{PokeApiItems}/{key}.png";

    private static bool IsMachine(string slug, string prefix) =>
        slug.Length > prefix.Length
        && slug.StartsWith(prefix, StringComparison.Ordinal)
        && slug.AsSpan(prefix.Length).IndexOfAnyExceptInRange('0', '9') < 0;
}
