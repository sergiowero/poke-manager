#!/usr/bin/env python3
"""Tests of generate_species.py. Run: python3 -m unittest tools/test_generate_species.py"""
import os, sys, tempfile, unittest

sys.path.insert(0, os.path.dirname(__file__))
import generate_species


def write(directory, name, text):
    with open(os.path.join(directory, name), "w", encoding="utf-8", newline="") as f:
        f.write(text)


class GenerateSpeciesTests(unittest.TestCase):
    def generate(self):
        directory = tempfile.mkdtemp()
        write(directory, "pokemon_species_flavor_text.csv",
              "species_id,version_id,language_id,flavor_text\n"
              '25,23,9,"Old\nEnglish text."\n'
              '25,30,9,"Newest\nEnglish text."\n'
              '25,12,9,"Gen 5 English text."\n'
              '25,30,7,"Texto­\nespañol."\n'
              '1,12,9,"Only an old English text."\n'
              '1,30,5,"Texto en francés."\n')
        write(directory, "pokedexes.csv",
              "id,region_id,identifier,is_main_series\n1,,national,1\n12,6,kalos-central,1\n21,7,updated-alola,1\n11,,conquest-gallery,0\n")
        write(directory, "pokemon_dex_numbers.csv",
              "species_id,pokedex_id,pokedex_number\n25,1,25\n25,12,36\n25,21,32\n25,11,7\n810,21,404\n")
        out = os.path.join(directory, "species.tsv")
        generate_species.main(directory, out)
        with open(out, encoding="utf-8") as f:
            return [line.rstrip("\n").split("\t") for line in f if not line.startswith("#")]

    def test_writes_spanish_and_english_descriptions_of_the_newest_supported_version_without_line_breaks(self):
        rows = self.generate()
        self.assertIn(["species", "25", "Textoespañol.", "Newest English text."], rows)

    def test_a_species_with_only_an_old_text_keeps_it_and_other_languages_are_ignored(self):
        rows = self.generate()
        self.assertIn(["species", "1", "", "Only an old English text."], rows)

    def test_writes_regional_dex_numbers_only_of_gen_6_and_7_dexes_and_of_species_up_to_809(self):
        rows = [row for row in self.generate() if row[0] == "dex"]
        self.assertEqual([["dex", "kalos-central", "25", "36"], ["dex", "updated-alola", "25", "32"]], rows)


if __name__ == "__main__":
    unittest.main()
