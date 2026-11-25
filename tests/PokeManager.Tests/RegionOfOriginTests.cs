using PokeManager.Core.Localization;
using PokeManager.Core.Pokedex;

namespace PokeManager.Tests;

public sealed class RegionOfOriginTests
{
    [Theory]
    [InlineData(25, "kanto")]
    [InlineData(152, "johto")]
    [InlineData(252, "hoenn")]
    [InlineData(387, "sinnoh")]
    [InlineData(494, "unova")]
    [InlineData(650, "kalos")]
    [InlineData(722, "alola")]
    public void La_region_de_origen_de_cada_primera_especie_de_una_generacion_sale_del_numero_nacional(int national, string region)
    {
        Assert.Equal(region, RegionOfOrigin.Of(national));
    }

    [Theory]
    [InlineData(1, "kanto")]
    [InlineData(151, "kanto")]
    [InlineData(251, "johto")]
    [InlineData(386, "hoenn")]
    [InlineData(493, "sinnoh")]
    [InlineData(649, "unova")]
    [InlineData(721, "kalos")]
    [InlineData(809, "alola")]
    public void Los_limites_de_cada_region_son_los_del_numero_nacional(int national, string region)
    {
        Assert.Equal(region, RegionOfOrigin.Of(national));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(810)]
    public void Un_numero_fuera_de_1_a_809_no_tiene_region(int national)
    {
        Assert.Null(RegionOfOrigin.Of(national));
    }

    [Fact]
    public void Todas_las_regiones_tienen_nombre_en_espanol_e_ingles_y_Kalos_se_llama_igual_en_ambos()
    {
        foreach (var region in RegionOfOrigin.All)
        {
            Assert.NotEqual("region." + region, Texts.Get("region." + region, "es"));
            Assert.NotEqual("region." + region, Texts.Get("region." + region, "en"));
        }
        Assert.Equal("Alola", Texts.Get("region.alola", "es"));
        Assert.Equal("Sinnoh", Texts.Get("region.sinnoh", "en"));
    }
}
