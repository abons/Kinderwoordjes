package com.hrbons.kinderwoordjes

import kotlin.random.Random

/**
 * De rondes van de twee letterspelletjes, net als in de web-app (app.js, "letterspelletjes"):
 * - [letterRonde]: een plaatje en drie letters, waarvan één de beginletter is;
 * - [plaatjeRonde]: een letter en drie plaatjes, waarvan precies één met die letter begint.
 * Woorden uit alle categorieën met [Categorie.alfabet], elk woord één keer, en niet de woorden die met "ij"
 * beginnen (in groep 1-2 een eigen klank), met c (citroen, chocola, cadeau: klinkt als s, sj of k, dus k of s
 * als afleider zou óók goed klinken) of met iets anders dan a-z (één). Kleine letters.
 * Puur, zodat het in een JVM-test draait.
 */
class Alfabet(categorieen: List<Categorie>, private val random: Random = Random.Default) {
    val woorden: List<Woord> = categorieen.filter { it.alfabet }.flatMap { it.woorden }
        .distinctBy { it.tekst }
        .filter { !it.tekst.startsWith("ij", ignoreCase = true) && it.tekst[0].lowercaseChar().let { c -> c in 'a'..'z' && c != 'c' } }
    val letters: List<Char> = woorden.map { letter(it) }.distinct().sorted()

    init {
        require(letters.size >= 3) { "te weinig letters voor drie keuzes" }
    }

    // Spel 1 trekt woorden, spel 2 letters: anders kwamen s en k (veel woorden) veel vaker dan de rest.
    private val woordRij = Rij(woorden, opVolgorde = false, random = random)
    private val letterRij = Rij(letters, opVolgorde = false, random = random)
    private val perLetter = letters.associateWith { l -> Rij(woorden.filter { letter(it) == l }, false, random) }

    data class LetterRonde(val woord: Woord, val letter: Char, val keuzes: List<Char>)
    data class PlaatjeRonde(val letter: Char, val woord: Woord, val keuzes: List<Woord>)

    fun letterRonde(): LetterRonde {
        val w = woordRij.volgende()
        val l = letter(w)
        return LetterRonde(w, l, (listOf(l) + anders(l)).shuffled(random))
    }

    fun plaatjeRonde(): PlaatjeRonde {
        val l = letterRij.volgende()
        val w = perLetter.getValue(l).volgende()
        // twee andere plaatjes met elk een andere beginletter, dus precies één goed antwoord
        val fout = anders(l).map { perLetter.getValue(it).volgende() }
        return PlaatjeRonde(l, w, (listOf(w) + fout).shuffled(random))
    }

    private fun anders(l: Char) = (letters - l).shuffled(random).take(2)

    companion object {
        fun letter(w: Woord) = w.tekst[0].lowercaseChar()
    }
}
