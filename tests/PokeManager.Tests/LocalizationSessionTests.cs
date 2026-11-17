using PKHeX.Core;
using PokeManager.Core;
using PokeManager.Core.Localization;
using PokeManager.Core.Saves;

namespace PokeManager.Tests;

public sealed class LocalizationSessionTests : IDisposable
{
    private const int Tackle = 33, Thunderbolt = 85, Surf = 57, Pikachu = 25, Squirtle = 7, Leftovers = 234, PokeBall = 4;

    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    private SaveSession Open(string language) => SaveSession.Open(_azahar.AddGame(GameVersion.US), language);

    private static PokemonDetail WithTackle(SaveSession session) =>
        session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = Pikachu, Level = 20, Moves = [Tackle, 0, 0, 0], HeldItem = Leftovers });

    // ----- Languages ---------------------------------------------------------------------------

    [Theory]
    [InlineData("fr", "es")]
    [InlineData("", "es")]
    [InlineData(null, "es")]
    [InlineData("de", "es")]
    [InlineData("en", "en")]
    [InlineData("ES", "es")]
    public void Only_spanish_and_english_are_supported_and_anything_else_is_spanish(string? requested, string expected)
    {
        Assert.Equal(expected, GameStringsProvider.Normalize(requested));
        Assert.Equal(expected, Open(requested ?? "").Language);
    }

    [Theory]
    [InlineData("es", "en")]
    [InlineData("en", "es")]
    public void The_secondary_language_is_the_other_one(string language, string secondary) =>
        Assert.Equal(secondary, GameStringsProvider.Secondary(language));

    // ----- Bilingual moves and items -----------------------------------------------------------

    [Fact]
    public void In_spanish_a_move_reads_spanish_then_english_in_parentheses()
    {
        var detail = WithTackle(Open("es"));

        Assert.Equal("Placaje (Tackle)", detail.Moves[0].Name);
    }

    [Fact]
    public void In_english_a_move_reads_english_then_spanish_in_parentheses()
    {
        var detail = WithTackle(Open("en"));

        Assert.Equal("Tackle (Placaje)", detail.Moves[0].Name);
    }

    [Fact]
    public void Empty_move_and_item_options_stay_as_a_dash_in_both_languages()
    {
        foreach (var language in new[] { "es", "en" })
        {
            var session = Open(language);
            var meta = session.GetMeta();
            var detail = WithTackle(session);

            Assert.Equal("—", meta.Moves.Single(m => m.Id == 0).Name);
            Assert.Equal("—", meta.HeldItems.Single(i => i.Id == 0).Name);
            Assert.Equal("—", detail.Moves[1].Name);
        }
    }

    [Fact]
    public void English_names_in_the_meta_pouches_equipped_item_and_summary_carry_both_languages()
    {
        var session = Open("en");
        var detail = WithTackle(session);
        session.SetPouch("Items", [new ItemCount(Leftovers, 1)]);

        var meta = session.GetMeta();
        var pouch = session.GetInventory().Single(p => p.Type == "Items");

        Assert.Equal("Leftovers (Restos)", detail.Summary.HeldItemName);
        Assert.Equal("Thunderbolt (Rayo)", meta.Moves.Single(m => m.Id == Thunderbolt).Name);
        Assert.Equal("Leftovers (Restos)", meta.HeldItems.Single(i => i.Id == Leftovers).Name);
        Assert.Equal("Leftovers (Restos)", pouch.Items.Single().Name);
        Assert.Equal("Leftovers (Restos)", pouch.LegalItems.Single(i => i.Id == Leftovers).Name);
    }

    [Fact]
    public void Battle_report_names_the_best_move_with_both_languages()
    {
        var session = Open("en");
        session.Update(SlotRef.InParty(0), new PokemonEdit { Species = Squirtle, Level = 50, Moves = [Surf, 0, 0, 0] });

        var matchup = session.GetMatchup(Pikachu, 0, 50);

        Assert.Equal("Surf", matchup.Ranking.Single().BestMove!.Name); // identical in both languages: shown once
        session.Update(SlotRef.InParty(0), new PokemonEdit { Moves = [Tackle, 0, 0, 0] });
        Assert.Equal("Tackle (Placaje)", session.GetMatchup(Pikachu, 0, 50).Ranking.Single().BestMove!.Name);
    }

    [Fact]
    public void A_name_that_is_the_same_in_both_languages_appears_once_without_parentheses()
    {
        foreach (var language in new[] { "es", "en" })
        {
            var session = Open(language);
            var meta = session.GetMeta();

            Assert.Equal("Surf", meta.Moves.Single(m => m.Id == Surf).Name);
            Assert.Equal("Poké Ball", meta.HeldItems.Single(i => i.Id == PokeBall).Name);
        }
        Assert.Equal("Surf", GameStringsProvider.Bilingual("Surf", "Surf"));
        Assert.Equal("Rayo (Thunderbolt)", GameStringsProvider.Bilingual("Rayo", "Thunderbolt"));
    }

    [Fact]
    public void Every_move_and_item_name_starts_with_the_active_language_name()
    {
        var es = GameStringsProvider.Get("es");
        var en = GameStringsProvider.Get("en");
        var spanish = Open("es").GetMeta();
        var english = Open("en").GetMeta();

        Assert.All(spanish.Moves.Where(m => m.Id > 0), m => Assert.StartsWith(es.movelist[m.Id], m.Name));
        Assert.All(english.Moves.Where(m => m.Id > 0), m => Assert.StartsWith(en.movelist[m.Id], m.Name));
        Assert.All(english.HeldItems.Where(i => i.Id > 0), i => Assert.StartsWith(en.itemlist[i.Id], i.Name));
    }

    // ----- Game names --------------------------------------------------------------------------

    [Fact]
    public void In_english_game_names_are_english_and_not_repeated_in_spanish()
    {
        var session = Open("en");
        var detail = WithTackle(session);
        session.SetPouch("Items", [new ItemCount(1, 1)]);
        session.UpdateTrainer(new TrainerEdit { Name = "Ash" });
        var meta = session.GetMeta();
        var en = GameStringsProvider.Get("en");

        Assert.Equal("Pikachu", detail.Summary.SpeciesName);
        Assert.Equal(en.natures[(int)Nature.Hardy], meta.Natures.Single(n => n.Id == (int)Nature.Hardy).Name);
        Assert.Equal(en.types[13], meta.Types.Single(t => t.Id == 13).Name); // Electric
        Assert.Equal("Electric", detail.Types[0].Name);
        Assert.Equal(en.abilitylist[detail.Ability], detail.AbilityName);
        Assert.Equal("Ultra Sun", session.GetInfo().GameName);
        Assert.Equal("Items", session.GetInventory().Single(p => p.Type == "Items").Name);
        Assert.Equal("Attack", meta.StatNames[1]);
        Assert.DoesNotContain("(", detail.AbilityName);
        Assert.DoesNotContain("(", detail.NatureName);
        Assert.DoesNotContain("(", detail.Summary.SpeciesName);
        Assert.DoesNotContain("(", detail.MetLocationName);
    }

    [Fact]
    public void In_spanish_game_names_are_spanish()
    {
        var session = Open("es");
        var detail = WithTackle(session);

        Assert.Equal(GameStringsProvider.Get("es").abilitylist[detail.Ability], detail.AbilityName);
        Assert.Equal("Objetos", session.GetInventory().Single(p => p.Type == "Items").Name);
        Assert.Equal("Ataque", session.GetMeta().StatNames[1]);
    }

    // ----- Changing the language of an open session --------------------------------------------

    [Fact]
    public void Changing_the_language_renames_everything_and_keeps_the_unsaved_changes()
    {
        var session = Open("es");
        WithTackle(session);
        Assert.True(session.Dirty);
        Assert.Equal("Rayo (Thunderbolt)", session.GetMeta().Moves.Single(m => m.Id == Thunderbolt).Name);

        session.SetLanguage("en");

        Assert.True(session.Dirty);
        Assert.True(session.GetInfo().Dirty);
        Assert.Equal("en", session.GetInfo().Language);
        Assert.Equal("Thunderbolt (Rayo)", session.GetMeta().Moves.Single(m => m.Id == Thunderbolt).Name);
        var detail = session.GetPokemon(SlotRef.InBox(0, 0));
        Assert.Equal("Tackle (Placaje)", detail.Moves[0].Name);
        Assert.Equal("Leftovers (Restos)", detail.Summary.HeldItemName);
        Assert.Equal(Pikachu, detail.Summary.Species);
        Assert.Equal(20, detail.Summary.Level);
        Assert.Equal("Ultra Sun", session.GetInfo().GameName);
    }

    [Fact]
    public void Switching_back_and_forth_returns_the_original_names()
    {
        var session = Open("es");
        WithTackle(session);

        session.SetLanguage("en");
        session.SetLanguage("es");

        Assert.Equal("Placaje (Tackle)", session.GetPokemon(SlotRef.InBox(0, 0)).Moves[0].Name);
        Assert.True(session.Dirty);
    }

    // ----- Error messages ----------------------------------------------------------------------

    [Fact]
    public void Session_errors_use_the_language_of_the_session()
    {
        var spanish = Assert.Throws<SaveSessionException>(() => Open("es").GetPokemon(SlotRef.InBox(0, 0)));
        var english = Assert.Throws<SaveSessionException>(() => Open("en").GetPokemon(SlotRef.InBox(0, 0)));

        Assert.Equal("No hay ningún Pokémon en caja 1, hueco 1.", spanish.Message);
        Assert.Equal("There is no Pokémon in box 1, slot 1.", english.Message);
    }

    [Fact]
    public void An_item_that_does_not_fit_the_pouch_is_reported_in_the_session_language()
    {
        var english = Assert.Throws<SaveSessionException>(() => Open("en").SetPouch("Items", [new ItemCount(155, 1)]));
        var spanish = Assert.Throws<SaveSessionException>(() => Open("es").SetPouch("Items", [new ItemCount(155, 1)]));

        Assert.Equal("'Oran Berry (Baya Aranja)' does not belong in this pouch.", english.Message);
        Assert.Equal("'Baya Aranja (Oran Berry)' no pertenece a este bolsillo.", spanish.Message);
    }

    [Fact]
    public void Editor_errors_are_translated_with_the_session_language()
    {
        var session = Open("en");

        var error = Assert.Throws<SaveSessionException>(() =>
            session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = Pikachu, Ivs = [1, 2] }));

        Assert.StartsWith("Expected 6 IV values", error.Message);
        Assert.StartsWith("Se esperaban 6 valores de IVs", error.Localize("es"));
    }

    // ----- Catalog -----------------------------------------------------------------------------

    [Fact]
    public void Every_catalog_key_has_a_non_empty_text_in_spanish_and_english()
    {
        Assert.NotEmpty(Texts.Keys);
        foreach (var key in Texts.Keys)
        {
            var (es, en) = Texts.Raw(key);
            Assert.False(string.IsNullOrWhiteSpace(es), $"{key} has no Spanish text");
            Assert.False(string.IsNullOrWhiteSpace(en), $"{key} has no English text");
        }
    }

    [Fact]
    public void Placeholders_match_between_the_two_translations()
    {
        foreach (var key in Texts.Keys)
        {
            var (es, en) = Texts.Raw(key);
            Assert.True(Placeholders(es).SetEquals(Placeholders(en)), $"{key}: placeholders differ between es and en");
        }
    }

    private static HashSet<string> Placeholders(string text) =>
        [.. System.Text.RegularExpressions.Regex.Matches(text, @"\{(\d+)(?::[^}]*)?\}").Select(m => m.Groups[1].Value)];

    [Fact]
    public void An_unknown_key_comes_back_as_the_key_itself()
    {
        Assert.Equal("no.such.key", Texts.Get("no.such.key", "en"));
    }

    [Fact]
    public void The_web_catalogs_have_the_same_keys_and_no_empty_texts()
    {
        var web = Path.Combine(FindRepositoryRoot(), "web", "src", "locales");
        var es = ReadCatalog(Path.Combine(web, "es.json"));
        var en = ReadCatalog(Path.Combine(web, "en.json"));

        Assert.NotEmpty(es);
        Assert.Equal(es.Keys.Order(), en.Keys.Order());
        foreach (var (key, text) in es.Concat(en))
            Assert.False(string.IsNullOrWhiteSpace(text), $"{key} is empty");
        foreach (var key in es.Keys)
            Assert.True(Placeholders2(es[key]).SetEquals(Placeholders2(en[key])), $"{key}: placeholders differ");
    }

    private static HashSet<string> Placeholders2(string text) =>
        [.. System.Text.RegularExpressions.Regex.Matches(text, @"\{([A-Za-z]+)\}").Select(m => m.Groups[1].Value)];

    private static Dictionary<string, string> ReadCatalog(string path) =>
        System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(path))!;

    private static string FindRepositoryRoot()
    {
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        {
            if (File.Exists(Path.Combine(dir.FullName, "PokeManager.sln")))
                return dir.FullName;
        }
        throw new InvalidOperationException("Repository root not found.");
    }

    // ----- Links and sprites do not depend on the language ------------------------------------

    [Fact]
    public void Dittobase_links_and_sprite_keys_are_the_same_in_both_languages()
    {
        var spanish = Open("es");
        var english = Open("en");
        var es = WithTackle(spanish);
        var en = WithTackle(english);

        Assert.Equal(es.HelpUrl, en.HelpUrl);
        Assert.Equal(es.ItemHelpUrl, en.ItemHelpUrl);
        Assert.Equal(es.AbilityHelpUrl, en.AbilityHelpUrl);
        Assert.Equal(es.Moves[0].HelpUrl, en.Moves[0].HelpUrl);
        Assert.Equal(es.Summary.SpriteKey, en.Summary.SpriteKey);
        Assert.Equal(es.Summary.ItemSpriteKey, en.Summary.ItemSpriteKey);
        Assert.Equal(spanish.GetInfo().DittobaseGame, english.GetInfo().DittobaseGame);

        var metaEs = spanish.GetMeta();
        var metaEn = english.GetMeta();
        Assert.Equal(metaEs.Species.OrderBy(s => s.Id).Select(s => (s.Id, s.SpriteKey, s.HelpUrl)), metaEn.Species.OrderBy(s => s.Id).Select(s => (s.Id, s.SpriteKey, s.HelpUrl)));
        Assert.Equal(metaEs.Moves.OrderBy(m => m.Id).Select(m => (m.Id, m.HelpUrl)), metaEn.Moves.OrderBy(m => m.Id).Select(m => (m.Id, m.HelpUrl)));
        Assert.Equal(metaEs.HeldItems.OrderBy(i => i.Id).Select(i => (i.Id, i.SpriteKey, i.HelpUrl)), metaEn.HeldItems.OrderBy(i => i.Id).Select(i => (i.Id, i.SpriteKey, i.HelpUrl)));
        Assert.Equal(metaEs.Balls.OrderBy(b => b.Id).Select(b => (b.Id, b.SpriteKey)), metaEn.Balls.OrderBy(b => b.Id).Select(b => (b.Id, b.SpriteKey)));
    }
}
