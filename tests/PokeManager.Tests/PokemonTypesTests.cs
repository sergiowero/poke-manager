using PKHeX.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Saves;

namespace PokeManager.Tests;

public sealed class PokemonTypesTests : IDisposable
{
    private const int Pikachu = 25, Charizard = 6, Vulpix = 37, AlolanForm = 1;
    private const int Fire = 9, Flying = 2, Electric = 12, Ice = 14;
    private static readonly SlotRef Slot = SlotRef.InBox(0, 0);

    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    private SaveSession OpenUltraSun() => SaveSession.Open(_azahar.AddGame(GameVersion.US));

    [Fact]
    public void Every_species_option_carries_its_base_form_types()
    {
        var meta = OpenUltraSun().GetMeta();

        Assert.Equal([Fire, Flying], meta.Species.Single(s => s.Id == Charizard).Types.Select(t => t.Id));
        Assert.Equal(["Fuego", "Volador"], meta.Species.Single(s => s.Id == Charizard).Types.Select(t => t.Name));
        var pikachu = Assert.Single(meta.Species.Single(s => s.Id == Pikachu).Types);
        Assert.Equal(Electric, pikachu.Id);
        Assert.All(meta.Species, s => Assert.NotEmpty(s.Types));
    }

    [Fact]
    public void Type_names_follow_the_session_language_in_the_species_list_and_in_box_summaries()
    {
        var session = OpenUltraSun();
        session.Update(Slot, new PokemonEdit { Species = Charizard });

        session.SetLanguage("en");
        Assert.Equal(["Fire", "Flying"], session.GetMeta().Species.Single(s => s.Id == Charizard).Types.Select(t => t.Name));
        Assert.Equal(["Fire", "Flying"], session.GetBox(0).Slots[0].Types.Select(t => t.Name));

        session.SetLanguage("es");
        Assert.Equal(["Fuego", "Volador"], session.GetMeta().Species.Single(s => s.Id == Charizard).Types.Select(t => t.Name));
        Assert.Equal(["Fuego", "Volador"], session.GetBox(0).Slots[0].Types.Select(t => t.Name));
    }

    [Fact]
    public void A_box_summary_lists_the_types_of_its_form_and_an_empty_slot_has_none()
    {
        var session = OpenUltraSun();
        session.Update(Slot, new PokemonEdit { Species = Vulpix, Form = AlolanForm });

        var slots = session.GetBox(0).Slots;

        Assert.Equal([Ice], slots[0].Types.Select(t => t.Id));
        Assert.True(slots[1].Empty);
        Assert.Empty(slots[1].Types);
    }
}
