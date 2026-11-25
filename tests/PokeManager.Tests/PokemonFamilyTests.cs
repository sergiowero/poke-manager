using PKHeX.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Saves;

namespace PokeManager.Tests;

public sealed class PokemonFamilyTests : IDisposable
{
    private const int Charmander = 4, Charmeleon = 5, Charizard = 6, Vulpix = 37, Ninetales = 38, Tauros = 128, Eevee = 133;
    private const int AlolanForm = 1;
    private static readonly SlotRef Slot = SlotRef.InBox(0, 0);

    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    private SaveSession OpenUltraSun() => SaveSession.Open(_azahar.AddGame(GameVersion.US));

    private static List<List<(int Species, int Form)>> Stages(PokemonDetail detail) =>
        [.. detail.Family.Select(stage => stage.Members.Select(m => (m.Species, m.Form)).ToList())];

    private static List<(int Stage, EvolutionMember Member)> Flatten(IEnumerable<EvolutionStage> family) =>
        [.. family.SelectMany(stage => stage.Members.Select(m => (stage.Stage, m)))];

    /// <summary>Members compare by value, conditions included (the records hold lists, which compare by reference).</summary>
    private static List<(int Stage, int Species, int Form, int? Level, string Conditions)> Shape(IEnumerable<EvolutionStage> family) =>
        [.. Flatten(family).Select(x => (x.Stage, x.Member.Species, x.Member.Form, x.Member.EvolutionLevel, string.Join("|", x.Member.Conditions)))];

    [Fact]
    public void The_detail_of_an_Eevee_has_the_same_family_as_the_combat_view()
    {
        var session = OpenUltraSun();

        var detail = session.Update(Slot, new PokemonEdit { Species = Eevee });

        var combat = session.GetMatchup(Eevee, 0, 50).Target.Family;
        Assert.Equal([0, 1], detail.Family.Select(s => s.Stage));
        Assert.Equal(Shape(combat), Shape(detail.Family));
        Assert.Equal(Eevee, Assert.Single(detail.Family[0].Members).Species);
        Assert.Equal(8, detail.Family[1].Members.Count);
    }

    [Fact]
    public void The_detail_of_a_Charmeleon_lists_the_whole_line_by_stage()
    {
        var detail = OpenUltraSun().Update(Slot, new PokemonEdit { Species = Charmeleon });

        Assert.Equal([[Charmander], [Charmeleon], [Charizard]], detail.Family.Select(s => s.Members.Select(m => m.Species).ToList()));
        Assert.Equal([0, 1, 2], detail.Family.Select(s => s.Stage));
    }

    [Fact]
    public void A_Pokemon_without_evolutions_has_a_family_of_one()
    {
        var detail = OpenUltraSun().Update(Slot, new PokemonEdit { Species = Tauros });

        var stage = Assert.Single(detail.Family);
        Assert.Equal(Tauros, Assert.Single(stage.Members).Species);
    }

    [Fact]
    public void The_Charmander_line_shows_the_level_each_member_evolves_at()
    {
        var detail = OpenUltraSun().Update(Slot, new PokemonEdit { Species = Charmeleon });

        var levels = Flatten(detail.Family).ToDictionary(x => x.Member.Species, x => x.Member.EvolutionLevel);
        Assert.Null(levels[Charmander]);
        Assert.Equal(16, levels[Charmeleon]);
        Assert.Equal(36, levels[Charizard]);
    }

    [Fact]
    public void Eevee_and_its_non_level_evolutions_have_no_evolution_level()
    {
        var detail = OpenUltraSun().Update(Slot, new PokemonEdit { Species = Eevee });

        Assert.All(Flatten(detail.Family), x => Assert.Null(x.Member.EvolutionLevel));
    }

    [Fact]
    public void A_Pokemon_without_evolutions_has_no_evolution_level()
    {
        var detail = OpenUltraSun().Update(Slot, new PokemonEdit { Species = Tauros });

        Assert.Null(Assert.Single(Assert.Single(detail.Family).Members).EvolutionLevel);
    }

    [Fact]
    public void The_combat_family_of_a_Charmander_carries_the_same_evolution_levels_as_the_detail()
    {
        var session = OpenUltraSun();
        var detail = session.Update(Slot, new PokemonEdit { Species = Charmander });

        var combat = session.GetMatchup(Charmander, 0, 50).Target.Family;

        Assert.Equal([null, 16, 36], Flatten(combat).Select(x => x.Member.EvolutionLevel));
        Assert.Equal(Shape(detail.Family), Shape(combat));
    }

    [Fact]
    public void An_Alolan_Vulpix_has_the_Alolan_forms_in_its_family()
    {
        var detail = OpenUltraSun().Update(Slot, new PokemonEdit { Species = Vulpix, Form = AlolanForm });

        Assert.Equal([[(Vulpix, AlolanForm)], [(Ninetales, AlolanForm)]], Stages(detail));
    }

    [Fact]
    public void Changing_the_species_changes_the_family()
    {
        var session = OpenUltraSun();
        session.Update(Slot, new PokemonEdit { Species = Tauros });

        var detail = session.Update(Slot, new PokemonEdit { Species = Charmander });

        Assert.Equal([[Charmander], [Charmeleon], [Charizard]], detail.Family.Select(s => s.Members.Select(m => m.Species).ToList()));
    }

    [Fact]
    public void Reading_a_detail_does_not_modify_the_save()
    {
        var game = _azahar.AddGame(GameVersion.US);
        var session = SaveSession.Open(game);
        session.Update(Slot, new PokemonEdit { Species = Charmeleon });
        session.WriteToDisk(backups: null, force: true);
        var reopened = SaveSession.Open(SaveDiscovery.FindGames(_azahar.Install).Single());

        var detail = reopened.GetPokemon(Slot);

        Assert.NotEmpty(detail.Family);
        Assert.False(reopened.Dirty);
        Assert.False(reopened.GetInfo().Dirty);
    }
}
