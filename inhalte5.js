// Kanzler-Duell und Nachrichtensprecherin (erzeugt von der lokalen Nvidia-KI, geprüft von Claude)
window.INHALTE_DUELL = {
 "moderatoren": [
  {
   "id": "m1",
   "name": "Jana Brenner",
   "rolle": "Moderatorin"
  },
  {
   "id": "m2",
   "name": "Tobias Kehl",
   "rolle": "Moderator"
  }
 ],
 "begruessung": [
  {
   "m": "m1",
   "text": "Guten Abend und herzlich willkommen zur grossen Wahlsendung hier in {LAND}. Ich bin Jana Brenner."
  },
  {
   "m": "m2",
   "text": "Und ich bin Tobias Kehl. Heute Abend fällt die Entscheidung: Wer regiert künftig unser Land?"
  },
  {
   "m": "m1",
   "text": "Zwei Kandidatinnen, zwei Visionen, eine Wahl. Lassen Sie uns gemeinsam den Abend eröffnen."
  }
 ],
 "fragen": [
  {
   "thema": "Wohnen",
   "m": "m1",
   "frage": "Mieten explodieren, WGs sind Luxus. Wie schaffen Sie bezahlbaren Wohnraum für Azubis und Studenten?",
   "antworten": [
    {
     "text": "Mietendeckel sofort, Spekulanten enteignen, gemeinnützige Bauförderung massiv ausweiten.",
     "richtung": "links"
    },
    {
     "text": "Bürokratie abbauen, serielle Bauweise fördern, Mittelstand bei Kosten entlasten.",
     "richtung": "mitte"
    },
    {
     "text": "Markt regelt das. Weniger Staat, mehr Eigenverantwortung, Eigentum fördern statt Miete.",
     "richtung": "rechts"
    },
    {
     "text": "Ich wohne ja selbst zur Miete, kenne das Problem gut.",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Und wer zahlt die Sanierung bestehender Gebäude?"
  },
  {
   "thema": "Klima",
   "m": "m2",
   "frage": "1,5 Grad Ziel verfehlt. Verbote oder Innovation: Was rettet das Klima schneller und sozial gerecht?",
   "antworten": [
    {
     "text": "Klimagerechtigkeit jetzt. Kohleausstieg sofort, ÖPNV gratis, Fleischsteuer einführen.",
     "richtung": "links"
    },
    {
     "text": "CO2-Preis steigen lassen, Technologieoffenheit, soziale Härtefälle abfedern.",
     "richtung": "mitte"
    },
    {
     "text": "Innovation statt Verbote. Kernfusion fördern, Wirtschaft nicht abwürgen.",
     "richtung": "rechts"
    },
    {
     "text": "Ich pflanze einen Baum pro Wahlkampfauftritt. Das reicht doch.",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wie erklären Sie Pendler die hohen Spritpreise?"
  },
  {
   "thema": "Schule",
   "m": "m1",
   "frage": "Lehrermangel, marode Gebäude, Pisa-Frust. Wie machen Sie Schulen fit für die Zukunft?",
   "antworten": [
    {
     "text": "Bildung kostenlos bis Master, kleinere Klassen, multiprofessionelle Teams Pflicht.",
     "richtung": "links"
    },
    {
     "text": "Digitalpakt 2.0, Quereinstieg erleichtern, Schulleitungen autonomer machen.",
     "richtung": "mitte"
    },
    {
     "text": "Leistung zählen, Noten ab Klasse 1, Elternwahlrecht bei Schulen stärken.",
     "richtung": "rechts"
    },
    {
     "text": "Ich war mal Klassensprecher. Weiss genau, wie Schulhofpolitik geht.",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Was tun gegen den akuten Lehrermangel morgen?"
  },
  {
   "thema": "Digitales",
   "m": "m2",
   "frage": "Funkloch im Klassenzimmer, Behörden faxten noch. Wie wird Digitalisierung endlich Chefsache?",
   "antworten": [
    {
     "text": "Internet als Grundrecht, Breitband staatlich, Open Source Pflicht in Behörden.",
     "richtung": "links"
    },
    {
     "text": "Glasfaser bis ins Haus, Verwaltung digital first, Datenschutz praxistauglich.",
     "richtung": "mitte"
    },
    {
     "text": "Privatwirtschaft macht Netz. Staat raushalten, 5G flächendeckend lizenzieren.",
     "richtung": "rechts"
    },
    {
     "text": "Mein Enkel erklärt mir das Internet. Der ist Digitalminister.",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wer haftet bei KI-Fehlentscheidungen im Amt?"
  },
  {
   "thema": "Steuern",
   "m": "m1",
   "frage": "Reiche werden reicher, Mitte zahlt. Wie sieht Ihr gerechtes Steuersystem aus?",
   "antworten": [
    {
     "text": "Vermögenssteuer hoch, Erbschaftssteuer schliessen, Spitzensteuer bei 50 Prozent.",
     "richtung": "links"
    },
    {
     "text": "Mitte entlasten, Schlüsse stopfen, Klima-Soli für Spitzenverdiener.",
     "richtung": "mitte"
    },
    {
     "text": "Flat Tax für alle. Weniger Steuern, mehr Netto, Bürokratie halbieren.",
     "richtung": "rechts"
    },
    {
     "text": "Steuern sind wie Wetter. Daran ändert kein Kanzler was.",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wie finanzieren Sie Infrastruktur ohne neue Schulden?"
  },
  {
   "thema": "Gesundheit",
   "m": "m2",
   "frage": "Praxen schliessen, Wartezeiten lang, Pflege kracht. Wie sichern Sie Versorgung für alle?",
   "antworten": [
    {
     "text": "Bürgerversicherung alle zahlen ein, Gewinnorientierung Kliniken verbieten, Personalbemessung.",
     "richtung": "links"
    },
    {
     "text": "Hausarztmodell stärken, Telemedizin Kasse, Pflegekammer bundesweit einführen.",
     "richtung": "mitte"
    },
    {
     "text": "Mehr Privatversicherung, Eigenverantwortung, Wettbewerb unter Kassen erzwingen.",
     "richtung": "rechts"
    },
    {
     "text": "Ich trinke täglich Ingwershot. Brauche keinen Arzt, nur Apotheke.",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Was tun gegen Landarztmangel auf dem Land?"
  },
  {
   "thema": "Verkehr",
   "m": "m1",
   "frage": "Stau, Bahnchaos, teure Tickets. Wie wird Mobilität bezahlbar, schnell und klimaneutral?",
   "antworten": [
    {
     "text": "Deutschlandticket 29 Euro, Bahn Vorrang, Auto raus aus Städten.",
     "richtung": "links"
    },
    {
     "text": "Schiene sanieren, E-Auto fördern, synthetische Kraftstoffe für Bestand.",
     "richtung": "mitte"
    },
    {
     "text": "Autobahnen ausbauen, Tempolimit ablehnen, Einzelverkehr Technologieoffenheit.",
     "richtung": "rechts"
    },
    {
     "text": "Ich fahre Dienstwagen. Das Ticket zahlt der Steuerzahler.",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wie finanzieren Sie die marode Schieneninfrastruktur?"
  },
  {
   "thema": "Rente",
   "m": "m2",
   "frage": "Boomer gehen, Kassen leer. Arbeiten bis 70 oder Rente ab 63? Ihr Plan?",
   "antworten": [
    {
     "text": "Rente mit 63 halten, Erwerbstätigenversicherung, Rentenniveau gesetzlich sichern.",
     "richtung": "links"
    },
    {
     "text": "Flexibler Renteneintritt, Aktienrente starten, Beitragssatz deckeln.",
     "richtung": "mitte"
    },
    {
     "text": "Renteneintritt an Lebenserwartung koppeln, Kapitaldeckung Pflicht, Privat vor Staat.",
     "richtung": "rechts"
    },
    {
     "text": "Ich gehe nie in Rente. Kanzler sein ist kein Job, ist Berufung.",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wer zahlt die Rente der heutigen 20-Jährigen?"
  },
  {
   "thema": "Sicherheit",
   "m": "m1",
   "frage": "Angst vor Kriminalität, Cyberangriffe, Extremismus. Wie schützen Sie Freiheit und Sicherheit?",
   "antworten": [
    {
     "text": "Soziale Prävention statt Überwachung, Polizei entlasten, Rassismus in Behörden aufklären.",
     "richtung": "links"
    },
    {
     "text": "Videobeweis an Brennpunkten, Cyberabwehrzentrum stärken, Verfassungsschutz reformieren.",
     "richtung": "mitte"
    },
    {
     "text": "Null Toleranz, mehr Gefängnisplätze, Vorratsdatenspeicherung wieder einführen.",
     "richtung": "rechts"
    },
    {
     "text": "Ich habe Bodyguards. Fühle mich sicher. Sie auch bald.",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wo endet Verhältnismäßigkeit bei Videoüberwachung?"
  },
  {
   "thema": "Migration",
   "m": "m2",
   "frage": "Fachkräftemangel trifft Asylkrise. Wie gestalten Sie Einwanderung human und nutzbringend?",
   "antworten": [
    {
     "text": "Bleiberecht bei Arbeit, Seenotrettung Pflicht, Kommunen finanziell stärker beteiligen.",
     "richtung": "links"
    },
    {
     "text": "Chancen-Aufenthaltsrecht, Verfahren beschleunigen, Integration fördern und fordern.",
     "richtung": "mitte"
    },
    {
     "text": "Grenzen schützen, Asyl nur noch subsidiär, Remigration konsequent durchsetzen.",
     "richtung": "rechts"
    },
    {
     "text": "Meine Oma war auch eingewandert. Aus Pommern. Läuft.",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wie vermeiden Sie Pull-Effekte bei großzügigen Regeln?"
  },
  {
   "thema": "Wirtschaft",
   "m": "m1",
   "frage": "Wie verhindern Sie, dass unser BIP nur noch aus Influencer-Einnahmen und Energy-Drink-Steuer besteht?",
   "antworten": [
    {
     "text": "Subventionen für echte Innovation statt TikTok-Träume",
     "richtung": "links"
    },
    {
     "text": "Ausgewogener Mix aus Förderung und freiem Markt",
     "richtung": "mitte"
    },
    {
     "text": "Steuern runter, dann regelt die unsichtbare Hand",
     "richtung": "rechts"
    },
    {
     "text": "Wirtschaft ist, wenn man trotzdem lacht",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Und wie finanzieren Sie das ohne neue Schulden?"
  },
  {
   "thema": "Energie",
   "m": "m2",
   "frage": "Atomkraft, Windräder oder Hamsterräder im Keller – was kommt in die Steckdose?",
   "antworten": [
    {
     "text": "Nur Erneuerbare, sofortiger Ausstieg aus allem Fossilen",
     "richtung": "links"
    },
    {
     "text": "Technologieoffen: Wasserstoff, Wind, temporär auch Gas",
     "richtung": "mitte"
    },
    {
     "text": "Kernkraft ist sauber, billig und sicher genug",
     "richtung": "rechts"
    },
    {
     "text": "Hauptsache der Toaster funktioniert morgens",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Was antworten Sie den Anwohnern neuer Trassen?"
  },
  {
   "thema": "Jugend",
   "m": "m1",
   "frage": "Wahlrecht ab 16, gratis Öffis oder Pflichtjahr – wie binden Sie die Generation Z?",
   "antworten": [
    {
     "text": "Wahlrecht ab 16, kostenloser ÖPNV, Klimaveto",
     "richtung": "links"
    },
    {
     "text": "Mehr Mitbestimmung in Schulen, digitale Verwaltunge",
     "richtung": "mitte"
    },
    {
     "text": "Leistung fördern, Frühstart in Ausbildung belohnen",
     "richtung": "rechts"
    },
    {
     "text": "Fragt doch einfach meinen Praktikanten",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wie erreichen Sie Jugendliche ohne TikTok-Account?"
  },
  {
   "thema": "Landwirtschaft",
   "m": "m2",
   "frage": "Bio für alle oder Massentierhaltung – wie sieht der Teller von morgen aus?",
   "antworten": [
    {
     "text": "Agrarwende jetzt: Öko-Prämie, weniger Fleischkonsum",
     "richtung": "links"
    },
    {
     "text": "Tierwohl-Label verpflichtend, Höfe wirtschaftlich sichern",
     "richtung": "mitte"
    },
    {
     "text": "Bauern kennen ihre Tiere am besten, Freiheit",
     "richtung": "rechts"
    },
    {
     "text": "Solange Ketchup draufpasst, ist mir egal",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wer zahlt die Mehrkosten für die Bio-Wurst?"
  },
  {
   "thema": "Kultur",
   "m": "m1",
   "frage": "Opernhaus sanieren oder Subkultur-Clubs retten – wo fliesst das knappe Geld hin?",
   "antworten": [
    {
     "text": "Freie Szene fördern, Hochkultur elitär abbauen",
     "richtung": "links"
    },
    {
     "text": "Breite Förderung: von Theater bis Techno-Club",
     "richtung": "mitte"
    },
    {
     "text": "Kultur muss sich am Markt beweisen",
     "richtung": "rechts"
    },
    {
     "text": "Ich singe lieber selbst im Chor",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wie definieren Sie 'relevante Kultur' überhaupt?"
  },
  {
   "thema": "Sport",
   "m": "m2",
   "frage": "Fussball-Milliarden oder Breitensport-Hallen – wo setzen Sie die Prämien?",
   "antworten": [
    {
     "text": "Vereine vor Profis, Hallen sanieren, Inklusion",
     "richtung": "links"
    },
    {
     "text": "Spitzensport fördern, Basis nicht vernachlässigen",
     "richtung": "mitte"
    },
    {
     "text": "Erfolg bringt Geld, Geld bringt Medaillen",
     "richtung": "rechts"
    },
    {
     "text": "Ich jogge nur zum Kühlschrank",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Was tun gegen Doping im Amateurbereich?"
  },
  {
   "thema": "Europa",
   "m": "m1",
   "frage": "Vereinigte Staaten von Europa oder nur lose Wirtschaftsgemeinschaft – Ihr Vision?",
   "antworten": [
    {
     "text": "Föderaler Bundesstaat, gemeinsame Armee, Budget",
     "richtung": "links"
    },
    {
     "text": "Stärkeres Parlament, aber nationale Veto-Rechte",
     "richtung": "mitte"
    },
    {
     "text": "Europa der Vaterländer, Brüssel schrumpfen",
     "richtung": "rechts"
    },
    {
     "text": "Hauptsache Roaming-Gebühren bleiben weg",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wie bringen Sie Ungarn und Polen auf Linie?"
  },
  {
   "thema": "Arbeit",
   "m": "m2",
   "frage": "Vier-Tage-Woche, Bedingungsloses Grundeinkommen oder Flexibilisierung bis zum Burnout?",
   "antworten": [
    {
     "text": "Vier-Tage-Woche bei vollem Lohn, BGE testen",
     "richtung": "links"
    },
    {
     "text": "Flexible Modelle, lebenslanges Lernen fördern",
     "richtung": "mitte"
    },
    {
     "text": "Marktwirtschaft braucht Einsatz, keine Geschenke",
     "richtung": "rechts"
    },
    {
     "text": "Arbeit ist, wenn man nicht schlafen kann",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wie finanzieren Sie die Vier-Tage-Woche in der Pflege?"
  },
  {
   "thema": "Tierschutz",
   "m": "m1",
   "frage": "Streichelzoo-Verbot, Tierversuchs-Stopp oder Jagd als Naturschutz – wo ist die Grenze?",
   "antworten": [
    {
     "text": "Grundrechte für Tiere, Versuche sofort verbieten",
     "richtung": "links"
    },
    {
     "text": "Haltungsverordnung verschärfen, Alternativen fördern",
     "richtung": "mitte"
    },
    {
     "text": "Nutztiere sind Eigentum, Jagd regelt Bestand",
     "richtung": "rechts"
    },
    {
     "text": "Mein Goldfisch wählt mich sowieso nicht",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Gilt Tierschutz auch für Mücken in der Nacht?"
  },
  {
   "thema": "Pflege",
   "m": "m2",
   "frage": "Pflegenotstand: Mehr Lohn, mehr Personal, Roboter oder Pflege durch Angehörige zwangsverpflichtet?",
   "antworten": [
    {
     "text": "Personalbemessung gesetzlich, Lohn rauf, Ausbildung gratis",
     "richtung": "links"
    },
    {
     "text": "Technik entlastet, Zuwanderung erleichtern, Angehörige entlasten",
     "richtung": "mitte"
    },
    {
     "text": "Privatvorsorge Pflicht, Markt regelt Angebot",
     "richtung": "rechts"
    },
    {
     "text": "Ich pflege meinen Tamagotchi vorbildlich",
     "richtung": "ausweichen"
    }
   ],
   "nachhaken": "Wer zahlt die Lohnerhöhung ohne Beitragssatz-Explosion?"
  }
 ],
 "uebergaenge": [
  {
   "m": "m1",
   "text": "Kommen wir nun zu den ersten Prognosen aus den Wahllokalen."
  },
  {
   "m": "m2",
   "text": "Werfen wir einen Blick auf die aktuellen Umfragewerte vor Schliessung der Büros."
  },
  {
   "m": "m1",
   "text": "Als nächstes hören wir die Reaktionen der Spitzenkandidaten im Wahlkampfhauptquartier."
  },
  {
   "m": "m2",
   "text": "Jetzt schalten wir live zu unserer Korrespondentin vor dem Parlament in der Hauptstadt."
  },
  {
   "m": "m1",
   "text": "Ein spannender Moment: Die ersten Hochrechnungen trudeln gerade ein."
  },
  {
   "m": "m2",
   "text": "Wie steht es um die Direktmandate in den umkämpften Wahlkreisen?"
  },
  {
   "m": "m1",
   "text": "Wir analysieren nun die Wählerwanderungen im Vergleich zur letzten Wahl."
  },
  {
   "m": "m2",
   "text": "Kurz vor dem Endergebnis: Die Koalitionsrechner laufen bereits auf Hochtouren."
  }
 ],
 "schluss": [
  {
   "m": "m1",
   "text": "Das war ein historischer Wahlabend in {LAND}. Vielen Dank für Ihre Aufmerksamkeit."
  },
  {
   "m": "m2",
   "text": "Jetzt sind Sie gefragt: Stimmen Sie ab, welche Koalition Sie präferieren. Gute Nacht."
  }
 ],
 "sprecherin": {
  "name": "Lea Sommer",
  "prognose": [
   "Nach ersten Prognosen liegt {SIEGER} mit {PROZENT} Prozent deutlich vorne.",
   "Die Prognose sieht {SIEGER} als stärkste Kraft im neuen Parlament.",
   "{SIEGER} könnte laut Prognose die nächste Regierung anführen.",
   "Ein klarer Vorsprung für {SIEGER} mit {PROZENT} Prozent in der ersten Prognose.",
   "Die Wahlprognose bestätigt den Trend der letzten Wochen für {SIEGER}.",
   "Mit {PROZENT} Prozent geht {SIEGER} als klarer Favorit in die Auszählung."
  ],
  "hochrechnung": [
   "Die Hochrechnung bestätigt: {SIEGER} kommt auf {PROZENT} Prozent, {ZWEITER} folgt auf Platz zwei.",
   "Aktuelle Hochrechnung: {SIEGER} erreicht {PROZENT} Prozent, während {ZWEITER} dahinter liegt.",
   "{SIEGER} baut den Vorsprung aus: {PROZENT} Prozent gegenüber {ZWEITER} in der Hochrechnung.",
   "In der Hochrechnung setzt sich {SIEGER} mit {PROZENT} Prozent deutlich von {ZWEITER} ab."
  ],
  "endergebnis": [
   "Das amtliche Endergebnis: {SIEGER} gewinnt mit {PROZENT} Prozent und erhält {SITZE} Sitze.",
   "{SIEGER} wird stärkste Kraft mit {PROZENT} Prozent und {SITZE} Sitzen im Parlament.",
   "Endgültig steht fest: {SIEGER} liegt vorn mit {PROZENT} Prozent und {SITZE} Mandaten.",
   "Das Wahlergebnis ist offiziell: {SIEGER} erreicht {PROZENT} Prozent, was {SITZE} Sitze bedeutet."
  ]
 }
};
