using PokeManager.Core.Pokedex;

namespace PokeManager.Tests;

/// <summary>Species descriptions (Spanish and English) and regional dex numbers, embedded from PokeAPI by tools/generate_species.py.</summary>
public sealed class SpeciesCatalogTests
{
    private const int Pikachu = 25;

    [Theory]
    [InlineData("es")]
    [InlineData("en")]
    public void Pikachu_tiene_descripcion_en_los_dos_idiomas_sin_saltos_de_linea(string language)
    {
        var text = SpeciesCatalog.Description(Pikachu, language);

        Assert.False(string.IsNullOrWhiteSpace(text));
        Assert.DoesNotContain('\n', text!);
        Assert.DoesNotContain('­', text);
    }

    [Theory]
    [InlineData("es", "texto", "", "texto")]
    [InlineData("es", "", "text", "text")]
    [InlineData("en", "texto", "", "texto")]
    [InlineData("en", "", "text", "text")]
    [InlineData("es", "texto", "text", "texto")]
    [InlineData("en", "texto", "text", "text")]
    public void Una_descripcion_que_falta_en_un_idioma_cae_al_otro(string language, string es, string en, string expected)
    {
        Assert.Equal(expected, SpeciesCatalog.Pick(es, en, language));
    }

    [Fact]
    public void Sin_descripcion_en_ningun_idioma_no_hay_texto()
    {
        Assert.Null(SpeciesCatalog.Pick("", "", "es"));
        Assert.Null(SpeciesCatalog.Pick("", "", "en"));
    }

    [Fact]
    public void La_descripcion_en_espanol_y_en_ingles_de_Pikachu_son_distintas()
    {
        Assert.NotEqual(SpeciesCatalog.Description(Pikachu, "es"), SpeciesCatalog.Description(Pikachu, "en"));
    }

    [Fact]
    public void Las_especies_1_a_809_tienen_descripcion_en_los_dos_idiomas()
    {
        foreach (var language in new[] { "es", "en" })
            for (var species = 1; species <= 809; species++)
                Assert.True(SpeciesCatalog.Description(species, language) is { Length: > 0 }, $"especie {species} ({language})");
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-3)]
    [InlineData(100000)]
    public void Una_especie_fuera_de_rango_no_tiene_descripcion_ni_lanza_excepcion(int species)
    {
        Assert.Null(SpeciesCatalog.Description(species, "es"));
        Assert.Null(SpeciesCatalog.Description(species, "en"));
    }

    [Fact]
    public void Pikachu_tiene_su_numero_en_Kalos_Central_en_el_Alola_original_y_en_el_Alola_actualizado()
    {
        Assert.Equal(36, SpeciesCatalog.DexNumber("kalos-central", Pikachu));
        Assert.Equal(25, SpeciesCatalog.DexNumber("original-alola", Pikachu));
        Assert.Equal(32, SpeciesCatalog.DexNumber("updated-alola", Pikachu));
    }

    [Fact]
    public void Un_pokedex_regional_solo_numera_las_especies_que_incluye()
    {
        // Bulbasaur is not in the Alola dex of Sun/Moon; Rowlet (722) is #1 there
        Assert.Null(SpeciesCatalog.DexNumber("original-alola", 1));
        Assert.Equal(1, SpeciesCatalog.DexNumber("original-alola", 722));
    }

    [Fact]
    public void Cada_pokedex_regional_de_Kalos_Hoenn_y_Alola_tiene_numeracion_contigua_desde_1()
    {
        foreach (var dex in new[] { "kalos-central", "kalos-coastal", "kalos-mountain", "updated-hoenn", "original-alola", "updated-alola", "updated-poni" })
        {
            var numbers = SpeciesCatalog.DexNumbers(dex);
            Assert.NotEmpty(numbers);
            Assert.Equal(Enumerable.Range(1, numbers.Count), numbers.Values.Order());
        }
    }
}
