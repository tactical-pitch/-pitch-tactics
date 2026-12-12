let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function unlockAudio(): void {
  getAudioContext();
}

export function playTacticalSound(type: 'whistle' | 'pass' | 'kick' | 'pickup'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.connect(ctx.destination);

  if (type === 'whistle') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2850, now);
    osc.frequency.setValueAtTime(3020, now + 0.08);
    osc.frequency.setValueAtTime(2880, now + 0.16);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.29);
  } else if (type === 'pass') {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.09);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.11);
  } else if (type === 'kick') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.16);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.19);
  } else if (type === 'pickup') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.06);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.08);
  }
}

export class SquadVoiceManager {
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioElements = new Map<string, HTMLAudioElement>();
  private sendSignal: (targetClientId: string, signal: unknown) => void;
  private soundEnabled = true;

  constructor(sendSignal: (targetClientId: string, signal: unknown) => void) {
    this.sendSignal = sendSignal;
  }

  setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
    for (const audio of this.audioElements.values()) {
      audio.muted = !enabled;
    }
  }

  async setMicEnabled(enabled: boolean, peerIds: string[], selfId: string): Promise<boolean> {
    if (!enabled) {
      if (this.localStream) {
        for (const track of this.localStream.getTracks()) {
          track.enabled = false;
        }
      }
      return false;
    }

    try {
      if (!this.localStream) {
        if (!navigator.mediaDevices?.getUserMedia) {
          return false;
        }
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } else {
        for (const track of this.localStream.getTracks()) {
          track.enabled = true;
        }
      }

      // Connect to peers deterministically (higher clientId initiates)
      for (const peerId of peerIds) {
        if (peerId === selfId) continue;
        if (!this.peers.has(peerId) && selfId > peerId) {
          await this.initiatePeer(peerId);
        } else if (this.peers.has(peerId)) {
          const pc = this.peers.get(peerId)!;
          this.attachLocalTracks(pc);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  private attachLocalTracks(pc: RTCPeerConnection): void {
    if (!this.localStream) return;
    const senders = pc.getSenders();
    for (const track of this.localStream.getTracks()) {
      const already = senders.some((s) => s.track?.id === track.id);
      if (!already) {
        pc.addTrack(track, this.localStream);
      }
    }
  }

  private createPeerConnection(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    this.attachLocalTracks(pc);

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.sendSignal(peerId, { type: 'ice', candidate: event.candidate });
      }
    };

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (!remoteStream) return;
      let audio = this.audioElements.get(peerId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        this.audioElements.set(peerId, audio);
      }
      audio.srcObject = remoteStream;
      audio.muted = !this.soundEnabled;
      audio.play().catch(() => {});
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.closePeer(peerId);
      }
    };

    this.peers.set(peerId, pc);
    return pc;
  }

  private async initiatePeer(peerId: string): Promise<void> {
    const pc = this.createPeerConnection(peerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.sendSignal(peerId, { type: 'sdp', description: pc.localDescription });
  }

  async handleSignal(fromClientId: string, rawSignal: unknown): Promise<void> {
    if (!rawSignal || typeof rawSignal !== 'object') return;
    const signal = rawSignal as {
      type?: string;
      description?: RTCSessionDescriptionInit;
      candidate?: RTCIceCandidateInit;
    };

    const pc = this.createPeerConnection(fromClientId);

    if (signal.type === 'sdp' && signal.description) {
      await pc.setRemoteDescription(new RTCSessionDescription(signal.description));
      if (signal.description.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendSignal(fromClientId, { type: 'sdp', description: pc.localDescription });
      }
    } else if (signal.type === 'ice' && signal.candidate) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      } catch {
        // Ignore stale ICE candidates
      }
    }
  }

  private closePeer(peerId: string): void {
    const pc = this.peers.get(peerId);
    if (pc) {
      pc.close();
      this.peers.delete(peerId);
    }
    const audio = this.audioElements.get(peerId);
    if (audio) {
      audio.srcObject = null;
      this.audioElements.delete(peerId);
    }
  }

  destroy(): void {
    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        track.stop();
      }
      this.localStream = null;
    }
  }
}
