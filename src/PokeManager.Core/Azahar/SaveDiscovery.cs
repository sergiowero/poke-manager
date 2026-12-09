using PKHeX.Core;
using PokeManager.Core.Localization;

namespace PokeManager.Core.Azahar;

/// <summary>A Pokémon save found in an emulator's files (Azahar's emulated SD card or a melonDS save folder).</summary>
public sealed record GameEntry(
    string Id,
    string TitleId,
    string TitleDir,
    string DataDir,
    string SavePath,
    string? ExtDataDir,
    string Version,
    string GameName,
    int Generation,
    string TrainerName,
    string PlayTime,
    DateTime LastModified,
    bool Valid = true,
    string? Problem = null,
    string Emulator = Emulators.EmulatorIds.Azahar);

public static class SaveDiscovery
{
    /// <summary>
    /// Walks every title on the emulated SD card and keeps the ones whose save data PKHeX recognizes,
    /// so any supported Pokémon game (including ROM hacks and Virtual Console) is found without a fixed list.
    /// </summary>
    public static IReadOnlyList<GameEntry> FindGames(AzaharInstall install, string language = GameStringsProvider.DefaultLanguage)
    {
        var result = new List<GameEntry>();
        foreach (var titleDir in EnumerateTitleDirs(install.SdmcDir))
        {
            var entry = TryReadTitle(titleDir, language);
            if (entry is not null)
                result.Add(entry);
        }
        return result;
    }

    public static GameEntry? FindGame(AzaharInstall install, string idOrName, string language = GameStringsProvider.DefaultLanguage) =>
        Match(FindGames(install, language), idOrName);

    /// <summary>The game whose id, title id (or its end), version or name matches, in that order of preference.</summary>
    public static GameEntry? Match(IReadOnlyList<GameEntry> games, string idOrName)
    {
        return games.FirstOrDefault(g => g.Id.Equals(idOrName, StringComparison.OrdinalIgnoreCase))
            ?? games.FirstOrDefault(g => g.TitleId.EndsWith(idOrName, StringComparison.OrdinalIgnoreCase))
            ?? games.FirstOrDefault(g => g.Version.Equals(idOrName, StringComparison.OrdinalIgnoreCase))
            ?? games.FirstOrDefault(g => g.GameName.Contains(idOrName, StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>Yields ".../title/&lt;high&gt;/&lt;low&gt;" directories for every console id on the SD card.</summary>
    public static IEnumerable<string> EnumerateTitleDirs(string sdmcDir)
    {
        var root = Path.Combine(sdmcDir, "Nintendo 3DS");
        if (!Directory.Exists(root))
            yield break;
        foreach (var id0 in SafeDirs(root))
        foreach (var id1 in SafeDirs(id0))
        {
            var title = Path.Combine(id1, "title");
            if (!Directory.Exists(title))
                continue;
            foreach (var high in SafeDirs(title))
            foreach (var low in SafeDirs(high))
                yield return low;
        }
    }

    public static GameEntry? TryReadTitle(string titleDir, string language = GameStringsProvider.DefaultLanguage)
    {
        var dataDir = Path.Combine(titleDir, "data");
        if (!Directory.Exists(dataDir))
            return null;

        foreach (var file in Directory.EnumerateFiles(dataDir, "*", SearchOption.AllDirectories))
        {
            var info = new FileInfo(file);
            if (!SaveUtil.IsSizeValid(info.Length))
                continue;
            if (!TryLoad(file, out var sav))
                continue;

            var low = Path.GetFileName(titleDir).ToLowerInvariant();
            var high = Path.GetFileName(Path.GetDirectoryName(titleDir)!).ToLowerInvariant();
            return new GameEntry(
                Id: high + low,
                TitleId: high + low,
                TitleDir: titleDir,
                DataDir: dataDir,
                SavePath: file,
                ExtDataDir: FindExtData(titleDir, low),
                Version: sav.Version.ToString(),
                GameName: GameStringsProvider.GetGameName(sav.Version, language),
                Generation: sav.Generation,
                TrainerName: sav.OT,
                PlayTime: sav.PlayTimeString.Replace('ː', ':'),
                LastModified: info.LastWriteTime);
        }
        return TryReadUnsavedTitle(titleDir, dataDir, language);
    }

    /// <summary>3DS Pokémon games by title id, used to name a save PKHeX cannot read yet.</summary>
    private static readonly Dictionary<string, string> KnownTitles = new(StringComparer.OrdinalIgnoreCase)
    {
        ["0004000000055d00"] = "Pokémon X",
        ["0004000000055e00"] = "Pokémon Y",
        ["000400000011c400"] = "Pokémon Omega Ruby",
        ["000400000011c500"] = "Pokémon Alpha Sapphire",
        ["0004000000164800"] = "Pokémon Sun",
        ["0004000000175e00"] = "Pokémon Moon",
        ["00040000001b5000"] = "Pokémon Ultra Sun",
        ["00040000001b5100"] = "Pokémon Ultra Moon",
    };

    public const string UnsavedProblemKey = "save.unsaved";

    public static string UnsavedProblem(string? language) => Texts.Get(UnsavedProblemKey, language);

    /// <summary>
    /// A known Pokémon title whose save file PKHeX rejects. The game creates the file on first boot and only
    /// fills it in on the first in-game save, so this is reported instead of silently hiding the game.
    /// </summary>
    private static GameEntry? TryReadUnsavedTitle(string titleDir, string dataDir, string language)
    {
        var low = Path.GetFileName(titleDir).ToLowerInvariant();
        var high = Path.GetFileName(Path.GetDirectoryName(titleDir)!).ToLowerInvariant();
        if (!KnownTitles.TryGetValue(high + low, out var name))
            return null;
        var file = Directory.EnumerateFiles(dataDir, "main", SearchOption.AllDirectories).FirstOrDefault();
        if (file is null)
            return null;
        return new GameEntry(
            high + low, high + low, titleDir, dataDir, file, FindExtData(titleDir, low),
            Version: "", GameName: name, Generation: 0, TrainerName: "", PlayTime: "",
            LastModified: File.GetLastWriteTime(file), Valid: false, Problem: UnsavedProblem(language));
    }

    public static bool TryLoad(string path, out SaveFile sav)
    {
        sav = null!;
        try
        {
            var data = File.ReadAllBytes(path);
            if (!SaveUtil.TryGetSaveFile(data, out var loaded, path) || loaded is null)
                return false;
            sav = loaded;
            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException)
        {
            return false;
        }
    }

    /// <summary>Extra data lives in ".../extdata/00000000/&lt;title low &gt;&gt; 8&gt;" next to the "title" folder.</summary>
    private static string? FindExtData(string titleDir, string low)
    {
        if (!uint.TryParse(low, System.Globalization.NumberStyles.HexNumber, null, out var id))
            return null;
        var id1 = Path.GetDirectoryName(Path.GetDirectoryName(Path.GetDirectoryName(titleDir)));
        if (id1 is null)
            return null;
        var root = Path.Combine(id1, "extdata", "00000000");
        if (!Directory.Exists(root))
            return null;
        var wanted = (id >> 8).ToString("X8");
        return SafeDirs(root).FirstOrDefault(d => Path.GetFileName(d).Equals(wanted, StringComparison.OrdinalIgnoreCase));
    }

    private static IEnumerable<string> SafeDirs(string path)
    {
        try { return Directory.GetDirectories(path); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return []; }
    }
}
