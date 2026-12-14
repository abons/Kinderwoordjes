package com.hrbons.kinderwoordjes

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.random.Random

/** De letterspelletjes op de echte woordenlijst: altijd precies één goed antwoord uit drie verschillende. */
class AlfabetTest {
    private val main = File("src/main")
    private val categorieen = Woorden.lees(File(main, "assets/woorden.json").readText())

    @Test
    fun geenKleurenVormenGetallenIjCOfDubbel() {
        val a = Alfabet(categorieen)
        val teksten = a.woorden.map { it.tekst }
        assertEquals(teksten.distinct(), teksten)
        assertFalse(teksten.any { it.startsWith("ij") })
        assertFalse('c' in a.letters) // citroen, chocola, cadeau: klinkt als s, sj of k
        for (weg in listOf("citroen", "chocola", "cadeau", "confetti")) assertFalse(weg, weg in teksten)
        for (weg in listOf("rood", "cirkel", "één", "twee")) assertFalse(weg, weg in teksten)
        assertTrue("hond" in teksten)
        assertTrue(a.letters.all { it in 'a'..'z' })
    }

    @Test
    fun letterRondeHeeftDrieVerschillendeLettersEnDeBeginletter() {
        for (seed in 0 until 50) {
            val a = Alfabet(categorieen, Random(seed))
            var vorige: Woord? = null
            repeat(300) {
                val r = a.letterRonde()
                assertEquals(3, r.keuzes.toSet().size)
                assertEquals(r.woord.tekst[0], r.letter)
                assertEquals(1, r.keuzes.count { it == r.letter })
                assertNotEquals(vorige, r.woord)
                vorige = r.woord
            }
        }
    }

    @Test
    fun plaatjeRondeHeeftPreciesEenPlaatjeMetDeLetter() {
        for (seed in 0 until 50) {
            val a = Alfabet(categorieen, Random(seed))
            var vorige: Char? = null
            repeat(300) {
                val r = a.plaatjeRonde()
                assertEquals(3, r.keuzes.map { Alfabet.letter(it) }.toSet().size)
                assertEquals(listOf(r.woord), r.keuzes.filter { Alfabet.letter(it) == r.letter })
                assertNotEquals(vorige, r.letter)
                vorige = r.letter
            }
        }
    }

    @Test
    fun spelletjesLezenEnPlaatjesBestaan() {
        val s = Woorden.leesSpelletjes(File(main, "assets/spelletjes.json").readText())
        assertEquals(listOf("letter", "plaatje"), s.map { it.id })
        for (sp in s) assertTrue(sp.plaatje, File(main, "res/drawable/${sp.plaatje}.xml").exists())
    }
}
