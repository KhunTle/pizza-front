function speakFallbackThai(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'th-TH';
    utterance.volume = 1;
    utterance.rate = 1;
    utterance.pitch = 1;

    const voices = synth.getVoices();
    const thaiVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith('th'),
    );
    if (thaiVoice) {
      utterance.voice = thaiVoice;
    }

    synth.speak(utterance);
  } catch {
    // ignore speech synthesis errors
  }
}

let activeVoiceAudio: HTMLAudioElement | null = null;

function playHumanVoiceAlert() {
  if (typeof window === 'undefined') return;
  try {
    if (activeVoiceAudio) {
      activeVoiceAudio.pause();
      activeVoiceAudio.currentTime = 0;
    }
    const audio = new Audio('/sounds/order-alert.mp3');
    audio.volume = 1;
    activeVoiceAudio = audio;
    void audio.play().catch(() => {
      speakFallbackThai('มีออเดอร์เข้าครับ');
    });
  } catch {
    speakFallbackThai('มีออเดอร์เข้าครับ');
  }
}

export function playOrderAlertSound() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const playTone = (
        freq: number,
        startOffset: number,
        duration: number,
      ) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
        gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
        gain.gain.exponentialRampToValueAtTime(
          0.85,
          ctx.currentTime + startOffset + 0.02,
        );
        gain.gain.exponentialRampToValueAtTime(
          0.001,
          ctx.currentTime + startOffset + duration,
        );
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + startOffset);
        osc.stop(ctx.currentTime + startOffset + duration);
      };

      playTone(880, 0, 0.28);
      playTone(1174.66, 0.24, 0.45);
    }

    window.setTimeout(() => {
      playHumanVoiceAlert();
    }, 520);
  } catch {
    // browser autoplay policy may block sound before user interaction
  }
}
