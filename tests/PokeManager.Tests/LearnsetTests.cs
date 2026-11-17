using PKHeX.Core;
using PokeManager.Core.Azahar;
using PokeManager.Core.Saves;

namespace PokeManager.Tests;

public sealed class LearnsetTests : IDisposable
{
    private const int Pikachu = 25;
    private const int Raichu = 26;
    private const int Gyarados = 130;

    private readonly FakeAzahar _azahar = new();

    public void Dispose() => _azahar.Dispose();

    private SaveSession Open(GameVersion version, string titleId = FakeAzahar.UltraSunTitle) =>
        SaveSession.Open(_azahar.AddGame(version, titleId));

    private static readonly SlotRef Slot = SlotRef.InBox(0, 0);

    [Fact]
    public void El_learnset_de_Pikachu_en_Ultrasol_trae_sus_movimientos_de_nivel_1_ordenados_por_nivel()
    {
        var detail = Open(GameVersion.US).Update(Slot, new PokemonEdit { Species = Pikachu });

        var levelUp = detail.Learnset.LevelUp;
        var impactrueno = Assert.Single(levelUp, m => m.Move == 84 && m.Level == 1);
        Assert.Contains("Impactrueno", impactrueno.Name);
        Assert.Contains("Thunder Shock", impactrueno.Name);
        Assert.Equal("Eléctrico", impactrueno.TypeName);
        Assert.Equal(30, impactrueno.Pp);
        Assert.NotNull(impactrueno.HelpUrl);
        Assert.Equal(levelUp.Select(m => m.Level).Order(), levelUp.Select(m => m.Level));
        Assert.Equal(1, levelUp[0].Level);
    }

    [Fact]
    public void Las_MT_de_Pikachu_incluyen_Rayo_MT24_y_no_Lanzallamas_MT35_ordenadas_por_numero()
    {
        var machines = Open(GameVersion.US).Update(Slot, new PokemonEdit { Species = Pikachu }).Learnset.Machines;

        var rayo = Assert.Single(machines, m => m.Move == 85);
        Assert.Equal("TM", rayo.Kind);
        Assert.Equal(24, rayo.Number);
        Assert.Contains("Rayo", rayo.Name);
        Assert.DoesNotContain(machines, m => m.Move == 53); // Lanzallamas, MT35
        Assert.Equal(machines.Select(m => m.Number).Order(), machines.Select(m => m.Number));
        Assert.All(machines, m => Assert.Equal("TM", m.Kind));
    }

    [Theory]
    [InlineData(GameVersion.X, "0004000000055d00", 3)]
    [InlineData(GameVersion.AS, "000400000011c500", 3)]
    public void Las_MO_compatibles_aparecen_con_etiqueta_MO_despues_de_las_MT(GameVersion version, string titleId, int surfHm)
    {
        var machines = Open(version, titleId).Update(Slot, new PokemonEdit { Species = Gyarados }).Learnset.Machines;

        var surf = Assert.Single(machines, m => m.Move == 57);
        Assert.Equal("HM", surf.Kind);
        Assert.Equal(surfHm, surf.Number);
        var firstHm = machines.ToList().FindIndex(m => m.Kind == "HM");
        Assert.True(firstHm > 0);
        Assert.All(machines.Skip(firstHm), m => Assert.Equal("HM", m.Kind));
        Assert.All(machines.Take(firstHm), m => Assert.Equal("TM", m.Kind));
    }

    [Fact]
    public void Rubi_Omega_y_Zafiro_Alfa_tienen_ademas_las_MO_de_Buceo()
    {
        var machines = Open(GameVersion.AS, "000400000011c500").Update(Slot, new PokemonEdit { Species = Gyarados }).Learnset.Machines;

        var dive = Assert.Single(machines, m => m.Move == 291);
        Assert.Equal("HM", dive.Kind);
        Assert.Equal(7, dive.Number);
    }

    [Fact]
    public void Una_forma_con_learnset_distinto_usa_el_de_esa_forma()
    {
        var session = Open(GameVersion.SN, "0004000000164800");
        var normal = session.Update(Slot, new PokemonEdit { Species = Raichu }).Learnset;
        var alola = session.Update(Slot, new PokemonEdit { Species = Raichu, Form = 1 }).Learnset;

        Assert.Contains(alola.LevelUp, m => m.Move == 94 && m.Level == 0); // Psíquico al evolucionar
        Assert.DoesNotContain(normal.LevelUp, m => m.Move == 94);
        Assert.Contains(alola.LevelUp, m => m.Move == 683); // Alola exclusivo
        Assert.DoesNotContain(normal.LevelUp, m => m.Move == 683);
        Assert.NotEqual(normal.Machines.Select(m => m.Move), alola.Machines.Select(m => m.Move));
    }

    [Fact]
    public void Consultar_el_learnset_no_cambia_los_movimientos_ni_ensucia_la_partida()
    {
        var game = _azahar.AddGame(GameVersion.US);
        var session = SaveSession.Open(game);
        session.Update(Slot, new PokemonEdit { Species = Pikachu, Moves = [85, 86, 98, 0] });
        session.WriteToDisk(backups: null, force: true);
        var reopened = SaveSession.Open(SaveDiscovery.FindGames(_azahar.Install).Single());

        var first = reopened.GetPokemon(Slot);
        var second = reopened.GetPokemon(Slot);

        var bytesBefore = reopened.ToBytes();
        var third = reopened.GetPokemon(Slot);

        Assert.NotEmpty(first.Learnset.LevelUp); // the read really computed a learnset
        Assert.NotEmpty(first.Learnset.Machines);
        Assert.False(reopened.Dirty);
        Assert.Equal([85, 86, 98, 0], first.Moves.Select(m => m.Move));
        Assert.Equal([85, 86, 98, 0], third.Moves.Select(m => m.Move));
        Assert.Equal(first.Moves.Select(m => m.PpUps), third.Moves.Select(m => m.PpUps));
        Assert.Equal(first.Moves.Select(m => m.Move), second.Moves.Select(m => m.Move));
        Assert.Equal(first.Learnset, second.Learnset, new LearnsetComparer());
        Assert.Equal(bytesBefore, reopened.ToBytes());
        Assert.False(reopened.Dirty);
    }

    [Fact]
    public void Un_huevo_trae_el_learnset_y_las_MT_vacios_sin_fallar()
    {
        var session = Open(GameVersion.US);
        var hatched = session.Update(Slot, new PokemonEdit { Species = Pikachu });
        Assert.NotEmpty(hatched.Learnset.LevelUp); // without the egg guard these would come back
        Assert.NotEmpty(hatched.Learnset.Machines);

        var egg = session.Update(Slot, new PokemonEdit { IsEgg = true });

        Assert.True(egg.Summary.IsEgg);
        Assert.Empty(egg.Learnset.LevelUp);
        Assert.Empty(egg.Learnset.Machines);
    }

    [Fact]
    public void Una_especie_sin_datos_en_el_juego_trae_el_learnset_y_las_MT_vacios_sin_fallar()
    {
        // Rowlet (722) exists in Gen 7 but has no data in X/Y; the editor never stores it, so describe it directly.
        var session = Open(GameVersion.X, "0004000000055d00");
        var pikachu = session.Update(Slot, new PokemonEdit { Species = Pikachu });
        Assert.NotEmpty(pikachu.Learnset.LevelUp);

        var learnset = session.DescribeLearnset(new PK6 { Species = 722 }, 0);

        Assert.Empty(learnset.LevelUp);
        Assert.Empty(learnset.Machines);
        foreach (var (species, form) in new (ushort, byte)[] { (900, 0), (Pikachu, 9), (2000, 0) })
        {
            var other = session.DescribeLearnset(new PK6 { Species = species }, form);
            Assert.Empty(other.LevelUp);
            Assert.Empty(other.Machines);
        }
    }

    [Fact]
    public void Aplicar_un_movimiento_equipado_del_learnset_lo_guarda_en_el_hueco_elegido_con_Mas_PP_a_0()
    {
        var game = _azahar.AddGame(GameVersion.US);
        var session = SaveSession.Open(game);
        session.Update(Slot, new PokemonEdit { Species = Pikachu, Moves = [33, 45, 98, 86], PpUps = [3, 2, 1, 3] });
        var thunderShock = session.GetPokemon(Slot).Learnset.LevelUp.First(m => m.Move == 84);

        // El editor reemplaza el hueco 2 y pone su Más PP a 0; el resto del borrador se queda como estaba.
        session.Update(Slot, new PokemonEdit { Moves = [33, thunderShock.Move, 98, 86], PpUps = [3, 0, 1, 3] });
        session.WriteToDisk(backups: null, force: true);

        var saved = SaveSession.Open(SaveDiscovery.FindGames(_azahar.Install).Single()).GetPokemon(Slot);
        Assert.Equal([33, 84, 98, 86], saved.Moves.Select(m => m.Move));
        Assert.Equal([3, 0, 1, 3], saved.Moves.Select(m => m.PpUps));
    }

    private sealed class LearnsetComparer : IEqualityComparer<LearnsetDto>
    {
        public bool Equals(LearnsetDto? x, LearnsetDto? y) =>
            x!.LevelUp.SequenceEqual(y!.LevelUp) && x.Machines.SequenceEqual(y.Machines);

        public int GetHashCode(LearnsetDto obj) => obj.LevelUp.Count;
    }
}
