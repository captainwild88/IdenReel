let current = null;

function pickVoice() {
  if (!("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((voice) => voice.lang === "en-AU") ||
    voices.find((voice) => voice.lang && voice.lang.toLowerCase().startsWith("en")) ||
    null
  );
}

export function speechAvailable() {
  return "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
}

export function speaking() {
  return Boolean(window.speechSynthesis && window.speechSynthesis.speaking);
}

export function stopSpeech() {
  current = null;
  if (window.speechSynthesis) window.speechSynthesis.cancel();
}

/** Speak text. Calling again with the same key stops. Returns whether it started. */
export function toggleSpeak(text, key, onend) {
  if (!speechAvailable()) return false;
  if (current === key) {
    stopSpeech();
    if (onend) onend();
    return false;
  }
  stopSpeech();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.96;
  utterance.lang = "en-AU";
  const voice = pickVoice();
  if (voice) utterance.voice = voice;
  utterance.onend = () => {
    if (current === key) current = null;
    if (onend) onend();
  };
  utterance.onerror = () => {
    current = null;
    if (onend) onend();
  };
  current = key;
  window.speechSynthesis.speak(utterance);
  return true;
}

if (typeof window !== "undefined" && window.speechSynthesis) {
  window.speechSynthesis.addEventListener?.("voiceschanged", () => {});
}
