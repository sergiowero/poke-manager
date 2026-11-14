using PKHeX.Core;
using PokeManager.Core;
using PokeManager.Core.Azahar;

namespace PokeManager.Tests;

/// <summary>A throwaway Azahar user directory with generated saves, so tests never touch a real emulator.</summary>
public sealed class FakeAzahar : IDisposable
{
    public const string UltraSunTitle = "00040000001b5000";

    public string Root { get; } = Path.Combine(Path.GetTempPath(), "poke-manager-tests", Guid.NewGuid().ToString("N"));
    public string UserDir => Path.Combine(Root, "azahar");
    public string GamesDir => Path.Combine(Root, "games");
    public AppPaths Paths { get; }

    public FakeAzahar()
    {
        Directory.CreateDirectory(Path.Combine(UserDir, "config"));
        Directory.CreateDirectory(Path.Combine(UserDir, "sysdata"));
        Directory.CreateDirectory(GamesDir);
        File.WriteAllText(Path.Combine(UserDir, "sysdata", "seed.bin"), "system");
        File.WriteAllText(Path.Combine(UserDir, "config", "qt-config.ini"), $"""
            [Data%20Storage]
            use_custom_storage\default=true
            use_custom_storage=false

            [UI]
            Paths\gamedirs\size=2
            Paths\gamedirs\1\path=INSTALLED
            Paths\gamedirs\2\path={GamesDir.Replace(@"\", @"\\")}
            Multiplayer\ip=
            Multiplayer\port\default=true
            Multiplayer\port=24872
            """);
        Paths = new AppPaths(Path.Combine(Root, "app-data"));
    }

    public AzaharInstall Install => AzaharInstall.FromUserDir(UserDir);

    public string TitleDir(string titleId) => Path.Combine(
        UserDir, "sdmc", "Nintendo 3DS", new string('0', 32), new string('0', 32),
        "title", titleId[..8], titleId[8..]);

    public string SavePath(string titleId, string fileName = "main") =>
        Path.Combine(TitleDir(titleId), "data", "00000001", fileName);

    /// <summary>Writes a blank save of a game where Azahar would keep it and returns the discovered entry.</summary>
    public GameEntry AddGame(GameVersion version, string titleId = UltraSunTitle, string trainer = "Tester", string fileName = "main")
    {
        return AddGame(CreateSave(version, trainer), titleId, fileName);
    }

    /// <summary>
    /// Bytes of a new, valid save. PKHeX's blank 3DS saves lack the footer signature the games write
    /// (and that PKHeX itself requires to recognize a file), so it is added and the checksums recomputed.
    /// </summary>
    public static byte[] CreateSave(GameVersion version, string trainer = "Tester")
    {
        var blank = BlankSaveFile.Get(version, trainer, LanguageID.Spanish);
        if (blank.Generation is not (6 or 7))
            return blank.Write(BinaryExportSetting.None).ToArray();

        const uint footerSignature = 0x42454546; // "BEEF"
        var data = blank.Write(BinaryExportSetting.None).ToArray();
        System.Buffers.Binary.BinaryPrimitives.WriteUInt32LittleEndian(data.AsSpan(data.Length - 0x1F0), footerSignature);
        if (!SaveUtil.TryGetSaveFile(data, out var sav, "main") || sav is null)
            throw new InvalidOperationException($"Could not build a valid {version} save.");
        return sav.Write(BinaryExportSetting.None).ToArray();
    }

    public GameEntry AddGame(byte[] saveData, string titleId = UltraSunTitle, string fileName = "main")
    {
        var path = SavePath(titleId, fileName);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllBytes(path, saveData);
        File.WriteAllBytes(Path.Combine(TitleDir(titleId), "data", "00000001.metadata"), new byte[16]);
        return SaveDiscovery.TryReadTitle(TitleDir(titleId))
            ?? throw new InvalidOperationException("The generated save was not discovered.");
    }

    public void Dispose()
    {
        try { Directory.Delete(Root, recursive: true); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}
