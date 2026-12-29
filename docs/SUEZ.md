# Was kommt an, wenn Suez gesperrt ist?

Am Tag 27 verschicken die Unternehmen im Modell fast so viele Waren wie sonst. In den Zielländern kommen **10,49 % weniger** an. Ein Teil der Ware, die heute hätte eintreffen sollen, ist noch auf See.

![Weltweiter Warenhandel im Modell. Nach der Sperre an Tag 5 bleibt der Versand nahe 100. Der Wareneingang fällt bis Tag 27 auf 89,51 und erreicht um Tag 42 wieder den Normalwert.](suez.svg)

[Alle 360 Tageswerte](suez.csv) · [Berechnung](../scripts/suez.ts) · [Modellannahmen](MODEL.md) · [Zurück zu Atlas](../README.md)

## Drei Fahrpläne für dieselbe Welt

Atlas startet dreimal mit denselben Handelsströmen und 4.200 Schiffsmarkern. Nach fünf normalen Tagen bleibt der Kanal entweder offen oder schließt vollständig für sechs beziehungsweise 90 Tage. Die Dauer ist bei der Routenwahl bekannt. Die Simulation läuft jeweils 120 Tage.

| Kanal | Warenversand an Tag 27 | Wareneingang an Tag 27 | Tiefster Wareneingang im Versuch |
|---|---:|---:|---|
| Offen | 100,00 | 100,00 | Bleibt bei 100,00 |
| 6 Tage gesperrt | 100,45 | 96,77 | 94,76 an Tag 24 |
| 90 Tage gesperrt | 99,93 | 89,51 | 89,51 an Tag 27 |

Alle Werte sind weltweite Tagesindizes. **100** entspricht dem Wert der grenzüberschreitenden Warenlieferungen an einem normalen Modelltag. Beide Reihen umfassen alle Transportwege. Die Zahlen beziehen sich auf den Warenwert zu Basispreisen. Eine Verdopplung der Frachtkosten verdoppelt also nicht den Wert der Ladung.

**Warum Tag 27?** An diesem Tag fällt der Wareneingang im langen Versuch am stärksten. Über alle 120 Tage, einschließlich der ersten fünf normalen Tage, fehlen im Mittel **1,10 %**. An Tag 45 liegt der Wareneingang schon bei 100,48, obwohl der Kanal weiter gesperrt ist.

## Der Kanal öffnet, die Lücke bleibt

Bei einer kurzen Sperre lohnt sich Warten für viele Schiffe. Im Sechs-Tage-Versuch ist der Kanal an Tag 11 wieder offen. In entfernten Häfen fehlen die verspäteten Lieferungen erst später. Der Tiefpunkt folgt 13 Tage nach der Öffnung. An Tag 41 treffen so viele Sendungen nachträglich ein, dass der Wareneingang bei 105,63 liegt.

Bei einer langen Sperre fahren viele Schiffe um das Kap der Guten Hoffnung. Später erreichen auch auf dieser längeren Strecke wieder regelmäßig Frachter ihr Ziel. Der Umweg bindet weiter Schiffe. So liegt die Containerfrachtrate an Tag 45 beim 2,18-Fachen ihres normalen Werts, während die Tagesimporte bereits aufgeholt haben.

## Wie sich ein Fehler in der Anzeige erkennen ließ

Die Anzeige „Goods arriving“ bezog sich zunächst auf den Versandindex. Dieser enthält auch Dienstleistungen. An Tag 27 der langen Sperre lag er bei 99,95. Wer nur Dienstleistungen herausrechnet, erhält 99,93. Erst die Frage, was im Zielland nach der Abfertigung ins Lager gelangt, führt zu **89,51**.

Der [Test der Lagerbilanz](../tests/engine.test.ts) rekonstruiert den Wareneingang aus anderen Größen. Für jedes Gebiet und jede Warengruppe gilt im Modell

> Abgefertigte Importe = Lagerbestand am Tagesende − Lagerbestand am Tagesanfang + Verbrauch − Lieferungen aus dem Inland

Das [Skript](../scripts/suez.ts) prüft diese Bilanz für die Weltsumme an allen 360 Beobachtungstagen. Die Werte müssen auf ein Millionstel des Normalwerts übereinstimmen. Diese Gegenprobe prüft die Buchhaltung im Modell. Ob sich reale Unternehmen so verhalten, bleibt eine andere Frage.

## Nachrechnen

Im [eingerichteten Projekt](../README.md#lokal-starten) genügt ein Befehl.

```bash
npm run case:suez
```

Der Lauf berechnet die drei Varianten, prüft die Bilanz und vergleicht die Ergebnisse mit CSV und Grafik. Wer das Modell ändert, kann beide Dateien mit `npm run case:suez -- --write` neu erzeugen.

In der [CSV](suez.csv) stehen `closure_days` für die Dauer der Sperre und `day` für den Modelltag. `goods_sent` und `goods_cleared` sind die zwei Reihen der Grafik. Die Datei enthält zusätzlich den Versand einschließlich Dienstleistungen (`trade_including_services`) und die Containerfrachtrate (`container_rate`), jeweils mit eigenem Normalwert 100. Die Grafik zeigt Tag 5 bis 45 der langen Sperre.

## Auf dem Globus

Wähle **Close Suez**, folge mit **Ride along** einem umgeleiteten Frachter und kehre mit **Back to route** zur Karte zurück. **Visit port** springt 21 Tage vor. Dort zeigt Atlas die Importe des Ziellands für alle Routen. Der Zeitpunkt hängt von deiner laufenden Simulation ab. Für den weltweiten Vergleich an einem festen Tag nutze die Tabelle oben.

Die Szenarien beruhen auf Handelsdaten von 2023 und vereinfachten Annahmen über Fahrtzeiten, Lager und Ausweichrouten. Schiffe sind modellierte Stellvertreter. Die Ergebnisse eignen sich zur Untersuchung von Zusammenhängen. Sie sind keine Prognose.
