using System.Buffers.Binary;

namespace PokeManager.Core.Azahar;

/// <summary>Finds the game file that matches a title id by reading cartridge headers in Azahar's game folders.</summary>
public static class RomFinder
{
    private static readonly string[] Extensions = [".3ds", ".cci", ".cxi", ".app"];

    public static string? Find(AzaharInstall install, string titleId)
    {
        foreach (var dir in install.GameDirs.Where(Directory.Exists))
        {
            IEnumerable<string> files;
            try
            {
                files = Directory.EnumerateFiles(dir, "*", new EnumerationOptions { RecurseSubdirectories = true, MaxRecursionDepth = 2, IgnoreInaccessible = true });
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                continue;
            }
            foreach (var file in files)
            {
                if (!Extensions.Contains(Path.GetExtension(file), StringComparer.OrdinalIgnoreCase))
                    continue;
                if (string.Equals(ReadTitleId(file), titleId, StringComparison.OrdinalIgnoreCase))
                    return file;
            }
        }
        return null;
    }

    /// <summary>Reads the 16-digit title id from an NCSD (cartridge dump) or NCCH (single partition) header.</summary>
    public static string? ReadTitleId(string path)
    {
        try
        {
            Span<byte> header = stackalloc byte[0x200];
            using var stream = File.OpenRead(path);
            if (stream.ReadAtLeast(header, header.Length, throwOnEndOfStream: false) < header.Length)
                return null;
            var magic = header.Slice(0x100, 4);
            if (magic.SequenceEqual("NCSD"u8))
                return BinaryPrimitives.ReadUInt64LittleEndian(header[0x108..]).ToString("x16");
            if (magic.SequenceEqual("NCCH"u8))
                return BinaryPrimitives.ReadUInt64LittleEndian(header[0x118..]).ToString("x16");
            return null;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return null;
        }
    }
}
