using PKHeX.Core;
using PokeManager.Core.Battle;
using PokeManager.Core.Saves;

namespace PokeManager.Tests;

/// <summary>Category, power and accuracy of every move the API shows come from moves.csv.</summary>
public sealed class MoveStatsDtoTests : IDisposable
{
    private const int Pikachu = 25, Squirtle = 7, Registeel = 379;
    private const int Tackle = 33, Hypnosis = 95, Quick = 129, Thunderbolt = 85, ThunderShock = 84, ShadowBall = 247, Gastly = 92;

    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    private SaveSession OpenUltraSun() => SaveSession.Open(_azahar.AddGame(GameVersion.US));

    [Fact]
    public void Los_huecos_equipados_traen_categoria_potencia_y_precision_y_el_hueco_vacio_trae_Estado_0_y_null()
    {
        var session = OpenUltraSun();

        var detail = session.Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = Pikachu, Moves = [Tackle, Quick, Hypnosis, 0] });

        Assert.Equal((MoveCategory.Physical, 40, (int?)100), (detail.Moves[0].Category, detail.Moves[0].Power, detail.Moves[0].Accuracy));
        Assert.Equal((MoveCategory.Special, 60, (int?)null), (detail.Moves[1].Category, detail.Moves[1].Power, detail.Moves[1].Accuracy));
        Assert.Equal((MoveCategory.Status, 0, (int?)60), (detail.Moves[2].Category, detail.Moves[2].Power, detail.Moves[2].Accuracy));
        Assert.Equal((MoveCategory.Status, 0, (int?)null), (detail.Moves[3].Category, detail.Moves[3].Power, detail.Moves[3].Accuracy));
    }

    [Fact]
    public void Los_aprendibles_por_nivel_y_por_MT_traen_categoria_potencia_y_precision()
    {
        var detail = OpenUltraSun().Update(SlotRef.InBox(0, 0), new PokemonEdit { Species = Pikachu });

        var levelUp = detail.Learnset.LevelUp;
        Assert.NotEmpty(levelUp);
        Assert.All(levelUp, m => Assert.Equal(MoveData.Get(m.Move), new MoveStats(m.Power, m.Category, m.Accuracy)));
        var thunderShock = levelUp.First(m => m.Move == ThunderShock);
        Assert.Equal((MoveCategory.Special, 40, (int?)100), (thunderShock.Category, thunderShock.Power, thunderShock.Accuracy));

        var machines = detail.Learnset.Machines;
        Assert.NotEmpty(machines);
        Assert.All(machines, m => Assert.Equal(MoveData.Get(m.Move), new MoveStats(m.Power, m.Category, m.Accuracy)));
        var rayo = machines.Single(m => m.Move == Thunderbolt);
        Assert.Equal((MoveCategory.Special, 90, (int?)100), (rayo.Category, rayo.Power, rayo.Accuracy));
    }

    [Fact]
    public void La_meta_trae_categoria_potencia_y_precision_en_cada_opcion_de_movimiento()
    {
        var moves = OpenUltraSun().GetMeta().Moves;

        Assert.All(moves.Where(m => m.Id > 0), m => Assert.Equal(MoveData.Get(m.Id), new MoveStats(m.Power, m.Category, m.Accuracy)));
        var hypnosis = moves.Single(m => m.Id == Hypnosis);
        Assert.Equal((MoveCategory.Status, 0, (int?)60), (hypnosis.Category, hypnosis.Power, hypnosis.Accuracy));
        var empty = moves.Single(m => m.Id == 0);
        Assert.Equal((MoveCategory.Status, 0, (int?)null), (empty.Category, empty.Power, empty.Accuracy));
    }

    [Fact]
    public void El_mejor_movimiento_del_ranking_trae_categoria_y_precision_ademas_de_potencia()
    {
        var session = OpenUltraSun();
        session.Update(SlotRef.InParty(0), new PokemonEdit { Species = Gastly, Level = 50, Moves = [ShadowBall, 0, 0, 0] });

        var best = Assert.Single(session.GetMatchup(Registeel, 0, 50).Ranking).BestMove!;

        Assert.Equal((MoveCategory.Special, 80, (int?)100), (best.Category, best.Power, best.Accuracy));
    }
}
