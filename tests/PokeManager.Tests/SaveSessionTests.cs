using PKHeX.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Saves;

namespace PokeManager.Tests;

public sealed class SaveSessionTests : IDisposable
{
    private const int Pikachu = 25;
    private const int Eevee = 133;
    private const int Litten = 725;

    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    private SaveSession OpenUltraSun() => SaveSession.Open(_azahar.AddGame(GameVersion.US));

    [Theory]
    [InlineData(GameVersion.X, "0004000000055d00", 6)]
    [InlineData(GameVersion.AS, "000400000011c500", 6)]
    [InlineData(GameVersion.SN, "0004000000164800", 7)]
    [InlineData(GameVersion.US, "00040000001b5000", 7)]
    public void Discovery_finds_every_3ds_generation(GameVersion version, string titleId, int generation)
    {
        _azahar.AddGame(version, titleId, trainer: "Ash");

        var game = Assert.Single(SaveDiscovery.FindGames(_azahar.Install));

        Assert.True(game.Valid);
        Assert.Equal(titleId, game.Id);
        Assert.Equal(version.ToString(), game.Version);
        Assert.Equal(generation, game.Generation);
        Assert.Equal("Ash", game.TrainerName);
    }

    [Fact]
    public void Discovery_reports_a_never_saved_file_instead_of_hiding_the_game()
    {
        var path = _azahar.SavePath(FakeAzahar.UltraSunTitle);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        File.WriteAllBytes(path, new byte[SaveUtil.SIZE_G7USUM]);

        var game = Assert.Single(SaveDiscovery.FindGames(_azahar.Install));

        Assert.False(game.Valid);
        Assert.Equal("Pokémon Ultra Sun", game.GameName);
        var error = Assert.Throws<SaveSessionException>(() => SaveSession.Open(game));
        Assert.Contains("Guarda la partida dentro del juego", error.Message);
    }

    [Fact]
    public void Discovery_ignores_titles_that_are_not_pokemon()
    {
        var other = _azahar.SavePath("0004000000030800", "save.bin");
        Directory.CreateDirectory(Path.GetDirectoryName(other)!);
        File.WriteAllBytes(other, new byte[1024]);

        Assert.Empty(SaveDiscovery.FindGames(_azahar.Install));
    }

    [Fact]
    public void Creating_a_pokemon_fills_in_names_sprite_and_help_link()
    {
        var session = OpenUltraSun();

        var detail = session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = Litten });

        Assert.Equal(Litten, detail.Summary.Species);
        Assert.Equal("Litten", detail.Summary.SpeciesName);
        Assert.Equal("litten", detail.Summary.SpriteKey);
        Assert.Equal("https://www.dittobase.com/ultra-sun-ultra-moon/pokedex/litten", detail.HelpUrl);
        Assert.NotEmpty(detail.AbilityName);
        Assert.Contains(detail.Moves, m => m.Move != 0 && m.Name.Length > 0);
        Assert.True(session.Dirty);
    }

    [Fact]
    public void Creating_a_pokemon_in_an_empty_slot_requires_a_species()
    {
        var session = OpenUltraSun();

        Assert.Throws<SaveSessionException>(() => session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Level = 50 }));
    }

    [Fact]
    public void Edits_survive_writing_to_disk_and_reopening()
    {
        var game = _azahar.AddGame(GameVersion.US);
        var session = SaveSession.Open(game);
        var slot = SlotRef.InBox(2, 7);
        session.Update(slot, new PokemonEdit { Species = Pikachu });

        session.Update(slot, new PokemonEdit
        {
            Nickname = "Chispa",
            Level = 77,
            Nature = (int)Nature.Timid,
            IsShiny = true,
            HeldItem = 234, // Leftovers
            Ivs = [31, 0, 31, 31, 31, 31],
            Evs = [4, 0, 0, 252, 0, 252],
            Moves = [85, 86, 98, 0], // Thunderbolt, Thunder Wave, Quick Attack
            PpUps = [3, 0, 0, 0],
        });
        session.WriteToDisk(backups: null, force: true);

        var reopened = SaveSession.Open(SaveDiscovery.FindGames(_azahar.Install).Single());
        var detail = reopened.GetPokemon(slot);

        Assert.True(reopened.GetInfo().ChecksumsValid);
        Assert.False(reopened.Dirty);
        Assert.Equal("Chispa", detail.Summary.Nickname);
        Assert.True(detail.Summary.IsNicknamed);
        Assert.Equal(77, detail.Summary.Level);
        Assert.True(detail.Summary.IsShiny);
        Assert.Equal("shiny/pikachu", detail.Summary.SpriteKey);
        Assert.Equal(234, detail.Summary.HeldItem);
        Assert.Equal("leftovers", detail.Summary.ItemSpriteKey);
        Assert.Equal((int)Nature.Timid, detail.Nature);
        Assert.Equal([31, 0, 31, 31, 31, 31], detail.Ivs);
        Assert.Equal([4, 0, 0, 252, 0, 252], detail.Evs);
        Assert.Equal([85, 86, 98, 0], detail.Moves.Select(m => m.Move));
        Assert.Equal(3, detail.Moves[0].PpUps);
        Assert.Equal(detail.Moves[0].MaxPp, detail.Moves[0].Pp);
        Assert.Equal("https://www.dittobase.com/ultra-sun-ultra-moon/moves/thunderbolt", detail.Moves[0].HelpUrl);
    }

    [Fact]
    public void Evs_over_the_total_limit_are_rejected_and_nothing_changes()
    {
        var session = OpenUltraSun();
        var slot = SlotRef.InBox(0, 0);
        session.Update(slot, new PokemonEdit { Species = Pikachu, Evs = [0, 0, 0, 0, 0, 0] });

        var error = Assert.Throws<SaveSessionException>(() =>
            session.Update(slot, new PokemonEdit { Evs = [252, 252, 252, 0, 0, 0] }));

        Assert.Contains("510", error.Message);
        Assert.Equal([0, 0, 0, 0, 0, 0], session.GetPokemon(slot).Evs);
    }

    [Fact]
    public void Changing_species_keeps_gender_and_ability_valid()
    {
        var session = OpenUltraSun();
        var slot = SlotRef.InBox(0, 0);
        session.Update(slot, new PokemonEdit { Species = Pikachu, Gender = 1 });

        var detail = session.Update(slot, new PokemonEdit { Species = 81 }); // Magnemite is genderless

        Assert.Equal(2, detail.Summary.Gender);
        Assert.Equal("Magnemite", detail.Summary.Nickname);
        Assert.Contains(detail.Options.Abilities, a => a.Ability == detail.Ability);
        Assert.Throws<SaveSessionException>(() => session.Update(slot, new PokemonEdit { Gender = 0 }));
    }

    [Fact]
    public void Alolan_form_gets_its_own_sprite_and_help_page()
    {
        var session = OpenUltraSun();

        var detail = session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = 37, Form = 1 }); // Vulpix

        Assert.Equal(1, detail.Summary.Form);
        Assert.Equal("vulpix-alola", detail.Summary.SpriteKey);
        Assert.Equal("https://www.dittobase.com/ultra-sun-ultra-moon/pokedex/vulpix-alola", detail.HelpUrl);
        Assert.Equal(2, detail.Options.Forms.Count);
    }

    [Fact]
    public void Species_from_a_later_game_is_rejected()
    {
        var session = OpenUltraSun();

        Assert.Throws<SaveSessionException>(() => session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = 810 }));
    }

    [Fact]
    public void Move_to_an_empty_slot_moves_and_to_an_occupied_slot_swaps()
    {
        var session = OpenUltraSun();
        var a = SlotRef.InBox(0, 0);
        var b = SlotRef.InBox(0, 1);
        var c = SlotRef.InBox(5, 29);
        session.Update(a, new PokemonEdit { Species = Pikachu });
        session.Update(b, new PokemonEdit { Species = Eevee });

        session.Move(a, c);
        Assert.True(session.GetBox(0).Slots[0].Empty);
        Assert.Equal(Pikachu, session.GetBox(5).Slots[29].Species);

        session.Move(c, b);
        Assert.Equal(Pikachu, session.GetBox(0).Slots[1].Species);
        Assert.Equal(Eevee, session.GetBox(5).Slots[29].Species);
    }

    [Fact]
    public void Clone_copies_and_delete_empties_the_slot()
    {
        var session = OpenUltraSun();
        var a = SlotRef.InBox(0, 0);
        var b = SlotRef.InBox(0, 1);
        session.Update(a, new PokemonEdit { Species = Pikachu, Nickname = "Uno" });

        session.Clone(a, b);
        Assert.Equal("Uno", session.GetPokemon(b).Summary.Nickname);

        session.Delete(a);
        Assert.True(session.GetBox(0).Slots[0].Empty);
        Assert.Equal(1, session.GetBoxes()[0].Count);
    }

    [Fact]
    public void Party_stays_contiguous_and_never_empty()
    {
        var session = OpenUltraSun();
        session.Update(SlotRef.InParty(0), new PokemonEdit { Species = Pikachu });
        session.Update(SlotRef.InParty(4), new PokemonEdit { Species = Eevee }); // lands on the first free slot

        var party = session.GetParty();
        Assert.Equal([Pikachu, Eevee, 0, 0, 0, 0], party.Select(p => p.Species));

        session.Move(SlotRef.InParty(0), SlotRef.InBox(0, 0));
        Assert.Equal([Eevee, 0, 0, 0, 0, 0], session.GetParty().Select(p => p.Species));
        Assert.Equal(Pikachu, session.GetBox(0).Slots[0].Species);

        Assert.Throws<SaveSessionException>(() => session.Move(SlotRef.InParty(0), SlotRef.InBox(0, 1)));
        Assert.Throws<SaveSessionException>(() => session.Delete(SlotRef.InParty(0)));
    }

    [Fact]
    public void Export_then_import_reproduces_the_pokemon()
    {
        var session = OpenUltraSun();
        var a = SlotRef.InBox(0, 0);
        session.Update(a, new PokemonEdit { Species = Pikachu, Nickname = "Viajero", Level = 42 });

        var (data, fileName) = session.Export(a);
        var imported = session.Import(SlotRef.InBox(1, 0), data);

        Assert.EndsWith(".pk7", fileName);
        Assert.Equal("Viajero", imported.Summary.Nickname);
        Assert.Equal(42, imported.Summary.Level);
        Assert.Equal(session.GetPokemon(a).Pid, imported.Pid);
    }

    [Fact]
    public void Import_rejects_garbage()
    {
        var session = OpenUltraSun();

        Assert.Throws<SaveSessionException>(() => session.Import(SlotRef.InBox(0, 0), new byte[40]));
    }

    [Fact]
    public void Trainer_edits_are_applied_and_validated()
    {
        var session = OpenUltraSun();

        var trainer = session.UpdateTrainer(new TrainerEdit { Name = "Sergio", Money = 123_456, PlayedHours = 12, PlayedMinutes = 34, Tid = 123456 });

        Assert.Equal("Sergio", trainer.Name);
        Assert.Equal(123_456, trainer.Money);
        Assert.Equal(12, trainer.PlayedHours);
        Assert.Equal(34, trainer.PlayedMinutes);
        Assert.Equal(123456, trainer.Tid);
        Assert.Equal(6, trainer.TidDigits);
        Assert.Throws<SaveSessionException>(() => session.UpdateTrainer(new TrainerEdit { Name = "" }));
        Assert.Throws<SaveSessionException>(() => session.UpdateTrainer(new TrainerEdit { Name = new string('x', 40) }));
        Assert.Equal(trainer.MaxMoney, session.UpdateTrainer(new TrainerEdit { Money = long.MaxValue }).Money);
    }

    [Fact]
    public void Inventory_pouch_is_replaced_and_clamped()
    {
        var session = OpenUltraSun();
        var pouch = session.GetInventory().Single(p => p.Type == nameof(InventoryType.Items)); // Gen 7 keeps balls with the items
        var master = pouch.LegalItems.Single(i => i.Id == 1);
        Assert.Equal("Objetos", pouch.Name);

        Assert.Equal("Master Ball", master.Name);
        Assert.Equal("master-ball", master.SpriteKey);

        var updated = session.SetPouch("Items", [new ItemCount(1, 5), new ItemCount(4, 100_000), new ItemCount(2, 0)]);

        Assert.Equal([1, 4], updated.Items.Select(i => i.Item));
        Assert.Equal(5, updated.Items[0].Count);
        Assert.Equal(updated.Items[1].MaxCount, updated.Items[1].Count);
        Assert.Equal(updated.Items.Select(i => (i.Item, i.Count)),
            session.GetInventory().Single(p => p.Type == "Items").Items.Select(i => (i.Item, i.Count)));
    }

    [Fact]
    public void Inventory_rejects_items_from_another_pouch_and_duplicates()
    {
        var session = OpenUltraSun();

        Assert.Throws<SaveSessionException>(() => session.SetPouch("Items", [new ItemCount(155, 1)])); // Oran Berry belongs to Berries
        Assert.Throws<SaveSessionException>(() => session.SetPouch("Items", [new ItemCount(1, 1), new ItemCount(1, 2)]));
        Assert.Throws<SaveSessionException>(() => session.SetPouch("Balls", [])); // no such pouch in Gen 7
        Assert.Throws<SaveSessionException>(() => session.SetPouch("NoExiste", []));
    }

    [Fact]
    public void Meta_lists_names_with_sprites_and_links_for_the_game()
    {
        var meta = OpenUltraSun().GetMeta();

        var pikachu = meta.Species.Single(s => s.Id == Pikachu);
        Assert.Equal("Pikachu", pikachu.Name);
        Assert.Equal("pikachu", pikachu.SpriteKey);
        Assert.Equal("https://www.dittobase.com/ultra-sun-ultra-moon/pokedex/pikachu", pikachu.HelpUrl);
        Assert.DoesNotContain(meta.Species, s => s.Id > 807);
        Assert.Equal("Rayo (Thunderbolt)", meta.Moves.Single(m => m.Id == 85).Name);
        Assert.Equal(15, meta.Moves.Single(m => m.Id == 85).Pp);
        Assert.Equal("Restos (Leftovers)", meta.HeldItems.Single(i => i.Id == 234).Name);
        Assert.Equal(25, meta.Natures.Count);
        var timid = meta.Natures.Single(n => n.Id == (int)Nature.Timid);
        Assert.Equal((5, 1), (timid.Up, timid.Down)); // +Speed, -Attack
        Assert.Equal("master-ball", meta.Balls.Single(b => b.Id == 1).SpriteKey);
        Assert.Equal(6, meta.StatNames.Count);
        Assert.NotEmpty(meta.Locations);
    }

    [Theory]
    [InlineData(GameVersion.RD, "red-blue")]
    [InlineData(GameVersion.C, "crystal")]
    [InlineData(GameVersion.Y, "x-y")]
    [InlineData(GameVersion.OR, "omega-ruby-alpha-sapphire")]
    [InlineData(GameVersion.MN, "sun-moon")]
    public void Other_games_open_edit_and_link_to_their_own_dittobase_section(GameVersion version, string segment)
    {
        var sav = BlankSaveFile.Get(version, "Tester", LanguageID.English);
        var session = SaveSession.FromSaveFile(sav, Path.Combine(_azahar.Root, "blank.sav"));

        var detail = session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = Pikachu, Level = 30 });

        Assert.Equal(segment, session.GetInfo().DittobaseGame);
        Assert.Equal($"https://www.dittobase.com/{segment}/pokedex/pikachu", detail.HelpUrl);
        Assert.Equal(30, detail.Summary.Level);
        Assert.Equal(Pikachu, session.GetBox(0).Slots[0].Species);
        Assert.NotEmpty(session.GetMeta().Species);
        Assert.NotEmpty(session.GetInventory());
    }
}
