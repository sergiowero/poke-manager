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

    [Fact]
    public void The_detail_of_an_Eevee_has_the_same_family_as_the_combat_view()
    {
        var session = OpenUltraSun();

        var detail = session.Update(Slot, new PokemonEdit { Species = Eevee });

        var combat = session.GetMatchup(Eevee, 0, 50).Target.Family;
        Assert.Equal([0, 1], detail.Family.Select(s => s.Stage));
        Assert.Equal(Flatten(combat), Flatten(detail.Family));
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
