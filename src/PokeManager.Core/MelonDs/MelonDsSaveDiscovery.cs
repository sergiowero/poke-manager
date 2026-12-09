using System.Security.Cryptography;
using System.Text;
using PKHeX.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Emulators;
using PokeManager.Core.Localization;

namespace PokeManager.Core.MelonDs;

/// <summary>Finds the Pokémon saves among the <c>.sav</c> files of melonDS's save folders.</summary>
public static class MelonDsSaveDiscovery
{
    /// <summary>
    /// Every <c>*.sav</c> that PKHeX recognizes, in the folders of <see cref="MelonDsInstall.SaveDirs"/> (not their
    /// subfolders). The saves of extra instances (<c>game.sav.2</c>…) are not <c>.sav</c> files, so they are left out.
    /// </summary>
    public static IReadOnlyList<GameEntry> FindGames(MelonDsInstall install, string language = GameStringsProvider.DefaultLanguage)
    {
        var result = new List<GameEntry>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var dir in install.SaveDirs)
        {
            foreach (var file in SafeFiles(dir))
            {
                if (!Path.GetExtension(file).Equals(".sav", StringComparison.OrdinalIgnoreCase) || !seen.Add(GameId(file)))
                    continue;
                if (TryReadSave(file, language) is { } entry)
                    result.Add(entry);
            }
        }
        return result;
    }

    /// <summary>A save file as a game entry, or null when it is not a Pokémon save.</summary>
    public static GameEntry? TryReadSave(string file, string language = GameStringsProvider.DefaultLanguage)
    {
        FileInfo info;
        try
        {
            info = new FileInfo(file);
            if (!info.Exists || !SaveUtil.IsSizeValid(info.Length))
                return null;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException)
        {
            return null;
        }

        var id = GameId(file);
        var dir = info.DirectoryName!;
        if (!SaveDiscovery.TryLoad(file, out var sav))
            return LooksLikeUnsavedPokemon(info)
                ? new GameEntry(id, id, dir, dir, info.FullName, null, Version: "", GameName: Path.GetFileNameWithoutExtension(file),
                    Generation: 0, TrainerName: "", PlayTime: "", LastModified: info.LastWriteTime, Valid: false,
                    Problem: SaveDiscovery.UnsavedProblem(language), Emulator: EmulatorIds.MelonDs)
                : null;

        return new GameEntry(
            Id: id,
            TitleId: id,
            TitleDir: dir,
            DataDir: dir,
            SavePath: info.FullName,
            ExtDataDir: null,
            Version: sav.Version.ToString(),
            GameName: GameStringsProvider.GetGameName(sav.Version, language),
            Generation: sav.Generation,
            TrainerName: sav.OT,
            PlayTime: sav.PlayTimeString.Replace('ː', ':'),
            LastModified: info.LastWriteTime,
            Emulator: EmulatorIds.MelonDs);
    }

    /// <summary>
    /// The id of a melonDS save: 16 hex digits from its full path, the same shape as a 3DS title id so backups, their
    /// archives and their folder names work alike. Moving the file gives it a new id (and its backups stay with the old one).
    /// </summary>
    public static string GameId(string file)
    {
        var full = Path.GetFullPath(file);
        if (OperatingSystem.IsWindows() || OperatingSystem.IsMacOS())
            full = full.ToLowerInvariant();
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(full)))[..16];
    }

    /// <summary>
    /// melonDS creates a Gen 4/5 save as 512 KB of 0xFF before the game first writes it. Such a file named after a
    /// Pokémon ROM is reported (as unsaved) instead of hidden, like a 3DS title with no in-game save yet.
    /// </summary>
    private static bool LooksLikeUnsavedPokemon(FileInfo info)
    {
        if (info.Length != 0x80000)
            return false;
        var name = info.Name.Normalize(NormalizationForm.FormD);
        if (!name.Replace("́", "").Contains("pokemon", StringComparison.OrdinalIgnoreCase))
            return false;
        try
        {
            var data = File.ReadAllBytes(info.FullName);
            return !data.AsSpan().ContainsAnyExcept((byte)0xFF);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return false;
        }
    }

    private static IEnumerable<string> SafeFiles(string dir)
    {
        try { return Directory.GetFiles(dir); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return []; }
    }
}
