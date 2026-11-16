namespace PokeManager.Core.Localization;

/// <summary>
/// An error whose text lives in the <see cref="Texts"/> catalog. <see cref="Exception.Message"/> is already rendered
/// (Spanish unless built with another language); callers that know the active language use <see cref="Localize"/>.
/// </summary>
public abstract class LocalizedException(string key, string language, object?[] args)
    : Exception(Texts.Get(key, language, args))
{
    public string Key { get; } = key;
    public IReadOnlyList<object?> Args { get; } = args;

    /// <summary>The message in another language, built from the same key and arguments.</summary>
    public string Localize(string? language) => Texts.Get(Key, language, [.. Args]);
}
