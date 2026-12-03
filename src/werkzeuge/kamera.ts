// Kamera: ein Foto direkt in der App aufnehmen (Andy, 03.12.: CutUp soll nicht nur Bilder
// aus der Galerie nehmen können).
//
// Handy und Tablet: Wir öffnen die eingebaute Kamera des Geräts (input mit „capture“).
// Das ist am zuverlässigsten und macht die schärfsten Fotos.
// Computer: Dort gibt es keine Kamera-App für Webseiten. Darum zeigen wir das Bild der
// Webcam in einem Fenster mit dem Knopf „Auslösen“.
//
// Das Foto bleibt auf dem Gerät. Das Werkzeug verkleinert es danach wie jedes andere Foto,
// dabei fallen Standortdaten weg.
import { meldung, sheet } from '../ui/hilfen';

/** Handy oder Tablet (Finger statt Maus)? */
export function mitFinger(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
}

/** Unsichtbares Eingabefeld, das auf Handy/Tablet direkt die Kamera öffnet. */
export function kameraInputHtml(): string {
  return '<input type="file" accept="image/*" capture="environment" hidden data-kamera>';
}

/**
 * Nimmt ein Foto auf. Am Handy über die Kamera des Geräts (das Eingabefeld meldet sich dann
 * selbst mit „change“), am Computer über die Webcam. Gibt am Computer das Foto zurück.
 */
export async function fotoAufnehmen(kameraInput: HTMLInputElement): Promise<Blob | null> {
  if (mitFinger() || !navigator.mediaDevices?.getUserMedia) {
    kameraInput.click();
    return null;
  }
  let strom: MediaStream;
  try {
    strom = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false });
  } catch {
    meldung('Die Kamera ist nicht erlaubt oder nicht da. Du kannst stattdessen ein Foto wählen.');
    kameraInput.click();
    return null;
  }
  return new Promise((fertig) => {
    let ergebnis: Blob | null = null;
    const zu = sheet('Foto aufnehmen', `
      <div class="kamera"><video autoplay playsinline muted aria-label="Kamerabild"></video></div>
      <div class="knopf-reihe">
        <button class="knopf" data-ausloesen>Auslösen</button>
      </div>
      <p class="klein">Das Foto bleibt auf deinem Gerät, bis du es bewusst teilst.</p>`,
    (s, schliessen) => {
      const video = s.querySelector('video')!;
      video.srcObject = strom;
      s.querySelector('[data-ausloesen]')!.addEventListener('click', () => {
        const cv = document.createElement('canvas');
        cv.width = video.videoWidth || 1280;
        cv.height = video.videoHeight || 720;
        cv.getContext('2d')!.drawImage(video, 0, 0, cv.width, cv.height);
        cv.toBlob((b) => { ergebnis = b; schliessen(); }, 'image/jpeg', 0.9);
      });
    });
    // Wenn das Fenster zugeht (Auslösen, ✕ oder Esc): Kamera ausschalten
    const pruefen = setInterval(() => {
      if (document.querySelector('.kamera video')) return;
      clearInterval(pruefen);
      strom.getTracks().forEach((t) => t.stop());
      fertig(ergebnis);
    }, 150);
    void zu;
  });
}
