using PokeManager.Core.Descriptions;

namespace PokeManager.Tests;

/// <summary>Flavor text of moves, abilities and items, embedded from PokeAPI in Spanish and English.</summary>
public sealed class DescriptionCatalogTests
{
    private const int Tackle = 33, Overgrow = 65, Leftovers = 234, ItemOnlyInEnglish = 123;

    [Fact]
    public void La_descripcion_de_Placaje_en_espanol_no_esta_vacia_y_no_tiene_saltos_de_linea_ni_guiones_suaves()
    {
        var text = DescriptionCatalog.Move(Tackle, "es");

        Assert.False(string.IsNullOrWhiteSpace(text));
        AssertClean(text!);
    }

    [Fact]
    public void La_descripcion_de_Placaje_en_ingles_es_distinta_de_la_espanola()
    {
        var english = DescriptionCatalog.Move(Tackle, "en");

        Assert.False(string.IsNullOrWhiteSpace(english));
        Assert.NotEqual(DescriptionCatalog.Move(Tackle, "es"), english);
    }

    [Theory]
    [InlineData("es")]
    [InlineData("en")]
    public void Espesura_y_Restos_tienen_descripcion_en_los_dos_idiomas(string language)
    {
        Assert.False(string.IsNullOrWhiteSpace(DescriptionCatalog.Ability(Overgrow, language)));
        Assert.False(string.IsNullOrWhiteSpace(DescriptionCatalog.Item(Leftovers, language)));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(100000)]
    public void El_id_0_y_los_ids_fuera_de_rango_no_tienen_descripcion_ni_lanzan_excepcion(int id)
    {
        foreach (var language in new[] { "es", "en" })
        {
            Assert.Null(DescriptionCatalog.Move(id, language));
            Assert.Null(DescriptionCatalog.Item(id, language));
            Assert.Null(DescriptionCatalog.Ability(id, language));
        }
    }

    [Fact]
    public void Todos_los_movimientos_1_a_728_y_habilidades_1_a_233_tienen_descripcion_en_los_dos_idiomas()
    {
        foreach (var language in new[] { "es", "en" })
        {
            for (var move = 1; move <= 728; move++)
                Assert.True(DescriptionCatalog.Move(move, language) is { Length: > 0 }, $"movimiento {move} ({language})");
            for (var ability = 1; ability <= 233; ability++)
                Assert.True(DescriptionCatalog.Ability(ability, language) is { Length: > 0 }, $"habilidad {ability} ({language})");
        }
    }

    [Fact]
    public void Ninguna_descripcion_contiene_saltos_de_linea_guiones_suaves_ni_espacios_dobles()
    {
        foreach (var language in new[] { "es", "en" })
        {
            for (var id = 1; id <= 1000; id++)
                foreach (var text in new[] { DescriptionCatalog.Move(id, language), DescriptionCatalog.Ability(id, language), DescriptionCatalog.Item(id, language) })
                    if (text is not null)
                        AssertClean(text);
        }
    }

    [Fact]
    public void Un_idioma_desconocido_usa_el_idioma_por_defecto()
    {
        Assert.Equal(DescriptionCatalog.Move(Tackle, "es"), DescriptionCatalog.Move(Tackle, "fr"));
        Assert.Equal(DescriptionCatalog.Move(Tackle, "es"), DescriptionCatalog.Move(Tackle, null));
    }

    [Theory]
    [InlineData("es")]
    [InlineData("en")]
    public void Sin_texto_en_el_idioma_pedido_se_usa_el_del_otro_idioma(string language)
    {
        // El objeto 123 solo tiene texto en inglés en el catálogo.
        var english = DescriptionCatalog.Item(ItemOnlyInEnglish, "en");

        Assert.False(string.IsNullOrWhiteSpace(english));
        Assert.Equal(english, DescriptionCatalog.Item(ItemOnlyInEnglish, language));
    }

    private static void AssertClean(string text)
    {
        Assert.DoesNotContain('\n', text);
        Assert.DoesNotContain('\r', text);
        Assert.DoesNotContain('\f', text);
        Assert.DoesNotContain('­', text);
        Assert.DoesNotContain("  ", text);
        Assert.Equal(text.Trim(), text);
    }
}
