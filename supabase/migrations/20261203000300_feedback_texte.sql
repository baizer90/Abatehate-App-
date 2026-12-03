-- Teil 9 (03.12.2026): Feedback gibt es nicht nur in Worten (Andy).
-- Auch ein Bild, die Stimme, ein Klang oder ein Sticker aus Skizzle sind Feedback.
-- Ändert nur die beiden Eröffnungstexte im Forum, und nur, wenn sie noch im Originalzustand sind
-- (falls das Team sie schon selbst geändert hat, bleibt das so). Darf mehrfach laufen.

update public.forum_beitraege
set text = 'Zeig dein unfertiges Werk.
Sag dazu, wobei du Rückmeldung möchtest: Farben? Aufbau? Aussage?
Antworte in Worten, mit einem Bild, deiner Stimme oder einem Sticker: Was wirkt? Was würdest du ausprobieren?'
where id = 'woran-arbeitest-du-1'
  and text = 'Zeig dein unfertiges Werk.
Sag dazu, wobei du Rückmeldung möchtest: Farben? Aufbau? Aussage?
Antworten bitte in Worten: Was wirkt? Was würdest du ausprobieren?';

update public.forum_beitraege
set text = 'Deine Gedanken und Verbesserungsvorschläge. Als Text, Bild, Stimme oder Sticker, ganz wie du magst.'
where id = 'feedback-1'
  and text = 'Deine Gedanken und Verbesserungsvorschläge.';
