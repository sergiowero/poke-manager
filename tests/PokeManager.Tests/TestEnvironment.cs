using System.Runtime.CompilerServices;
using PokeManager.Core.MelonDs;

namespace PokeManager.Tests;

internal static class TestEnvironment
{
    /// <summary>
    /// Keeps a real melonDS of the machine running the tests out of them: auto-detection reads this variable first, and
    /// a folder that does not exist means no melonDS. Tests that want melonDS pass their own config folder.
    /// </summary>
    [ModuleInitializer]
    internal static void HideRealMelonDs()
    {
        Environment.SetEnvironmentVariable(MelonDsInstall.ConfigDirEnvVar, Path.Combine(Path.GetTempPath(), "poke-manager-tests", "no-melonds"));
        Environment.SetEnvironmentVariable(MelonDsInstall.SaveDirsEnvVar, null);
    }
}
