using System.Buffers.Binary;
using System.Security.Cryptography;

namespace PokeManager.Core.Trade;

/// <summary>
/// Gives an emulated console a new identity. A multiplayer room refuses two members with the same
/// console id, so a cloned profile needs a different one before it can join its original.
/// </summary>
public static class ConsoleIdPatcher
{
    private const uint BlockConsoleId1 = 0x00090000;
    private const uint BlockConsoleId2 = 0x00090001;
    private const uint BlockRandomNumber = 0x00090002;
    private const int EntrySize = 12;

    public static string GetConfigPath(string nandDir) => Path.Combine(
        nandDir, "data", "00000000000000000000000000000000", "sysdata", "00010017", "00000000", "config");

    /// <summary>Rewrites the console id blocks of the 3DS system config save. Returns false when the file has no such blocks.</summary>
    public static bool Regenerate(string configPath)
    {
        if (!File.Exists(configPath))
            return false;
        var data = File.ReadAllBytes(configPath);
        if (!TryPatch(data, RandomNumberGenerator.GetBytes(8)))
            return false;
        File.WriteAllBytes(configPath, data);
        return true;
    }

    public static ulong? ReadConsoleId(byte[] config)
    {
        var offset = FindBlock(config, BlockConsoleId2, 8);
        return offset < 0 ? null : BinaryPrimitives.ReadUInt64LittleEndian(config.AsSpan(offset, 8));
    }

    /// <summary>
    /// The config save is a table of 12-byte entries (block id, offset or inline data, size, flags).
    /// Blocks of up to 4 bytes keep their data inline; larger ones point into the file.
    /// </summary>
    public static bool TryPatch(byte[] config, ReadOnlySpan<byte> newId)
    {
        var id1 = FindBlock(config, BlockConsoleId1, 8);
        var id2 = FindBlock(config, BlockConsoleId2, 8);
        if (id1 < 0 && id2 < 0)
            return false;

        if (id1 >= 0) newId[..8].CopyTo(config.AsSpan(id1, 8));
        if (id2 >= 0) newId[..8].CopyTo(config.AsSpan(id2, 8));
        var random = FindBlock(config, BlockRandomNumber, 4);
        if (random >= 0)
            newId[4..8].CopyTo(config.AsSpan(random, 4));
        return true;
    }

    /// <summary>Returns the file offset of a block's data, or -1.</summary>
    private static int FindBlock(byte[] config, uint blockId, int size)
    {
        if (config.Length < 4)
            return -1;
        var entries = BinaryPrimitives.ReadUInt16LittleEndian(config);
        for (var i = 0; i < entries; i++)
        {
            var entry = 4 + i * EntrySize;
            if (entry + EntrySize > config.Length)
                return -1;
            if (BinaryPrimitives.ReadUInt32LittleEndian(config.AsSpan(entry)) != blockId)
                continue;
            if (BinaryPrimitives.ReadUInt16LittleEndian(config.AsSpan(entry + 8)) != size)
                return -1;
            if (size <= 4)
                return entry + 4;
            var offset = (int)BinaryPrimitives.ReadUInt32LittleEndian(config.AsSpan(entry + 4));
            return offset >= 0 && offset + size <= config.Length ? offset : -1;
        }
        return -1;
    }
}
