/**
 * Web implementation bridge for @livekit/react-native.
 * On web, Metro resolves @livekit/react-native to this module, which uses
 * `livekit-client` and HTML5 <video>/<audio> elements so LiveKit video & audio
 * rooms work seamlessly in the browser as well as on Android/iOS.
 */
const React = require("react");
const {
  Room,
  RoomEvent,
  ParticipantEvent,
  ConnectionState,
  Track,
} = require("livekit-client");

const RoomContext = React.createContext(null);

function registerGlobals() {
  // Browser already provides WebRTC globals (RTCPeerConnection, navigator.mediaDevices)
}

const AudioSession = {
  startAudioSession: async () => {},
  stopAudioSession: async () => {},
  configureAudio: async () => {},
  selectAudioOutput: async () => {},
};

const AndroidAudioTypePresets = {
  communication: {},
  media: {},
};

function RemoteAudioRenderer({ room }) {
  const containerRef = React.useRef(null);

  React.useEffect(() => {
    if (!room || typeof document === "undefined") return;

    const attachAudioTracks = () => {
      const container = containerRef.current;
      if (!container) return;
      container.innerHTML = "";
      room.remoteParticipants.forEach((participant) => {
        participant.audioTrackPublications.forEach((pub) => {
          if (pub.audioTrack) {
            const el = pub.audioTrack.attach();
            el.autoplay = true;
            el.playsInline = true;
            container.appendChild(el);
          }
        });
      });
    };

    attachAudioTracks();
    room.on(RoomEvent.TrackSubscribed, attachAudioTracks);
    room.on(RoomEvent.TrackUnsubscribed, attachAudioTracks);
    room.on(RoomEvent.ParticipantConnected, attachAudioTracks);
    room.on(RoomEvent.ParticipantDisconnected, attachAudioTracks);

    return () => {
      room.off(RoomEvent.TrackSubscribed, attachAudioTracks);
      room.off(RoomEvent.TrackUnsubscribed, attachAudioTracks);
      room.off(RoomEvent.ParticipantConnected, attachAudioTracks);
      room.off(RoomEvent.ParticipantDisconnected, attachAudioTracks);
    };
  }, [room]);

  return React.createElement("div", {
    ref: containerRef,
    style: { display: "none" },
  });
}

function LiveKitRoom({
  serverUrl,
  token,
  connect = true,
  audio = false,
  video = false,
  options,
  onConnected,
  onDisconnected,
  onError,
  children,
}) {
  const [room] = React.useState(() => new Room(options || {}));
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);

  React.useEffect(() => {
    if (!connect || !serverUrl || !token) return;
    let cancelled = false;

    const handleConnected = () => {
      if (cancelled) return;
      forceUpdate();
      if (onConnected) onConnected();
    };

    const handleDisconnected = () => {
      if (cancelled) return;
      forceUpdate();
      if (onDisconnected) onDisconnected();
    };

    room.on(RoomEvent.Connected, handleConnected);
    room.on(RoomEvent.Disconnected, handleDisconnected);
    room.on(RoomEvent.ConnectionStateChanged, forceUpdate);

    (async () => {
      try {
        await room.connect(serverUrl, token);
        if (cancelled) return;
        if (audio) {
          await room.localParticipant.setMicrophoneEnabled(true).catch(() => {});
        }
        if (video) {
          await room.localParticipant.setCameraEnabled(true).catch(() => {});
        }
        forceUpdate();
      } catch (err) {
        if (onError) onError(err);
      }
    })();

    return () => {
      cancelled = true;
      room.off(RoomEvent.Connected, handleConnected);
      room.off(RoomEvent.Disconnected, handleDisconnected);
      room.off(RoomEvent.ConnectionStateChanged, forceUpdate);
      room.disconnect().catch(() => {});
    };
  }, [room, serverUrl, token, connect, audio, video]);

  return React.createElement(
    RoomContext.Provider,
    { value: room },
    React.createElement(RemoteAudioRenderer, { room }),
    children
  );
}

function useRoomContext() {
  return React.useContext(RoomContext);
}

function useConnectionState(roomArg) {
  const ctxRoom = useRoomContext();
  const room = roomArg || ctxRoom;
  const [state, setState] = React.useState(
    room ? room.state : ConnectionState.Disconnected
  );

  React.useEffect(() => {
    if (!room) return;
    setState(room.state);
    const handler = (newState) => setState(newState);
    room.on(RoomEvent.ConnectionStateChanged, handler);
    return () => {
      room.off(RoomEvent.ConnectionStateChanged, handler);
    };
  }, [room]);

  return state;
}

function useLocalParticipant(options) {
  const ctxRoom = useRoomContext();
  const room = (options && options.room) || ctxRoom;
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);

  React.useEffect(() => {
    if (!room) return;
    const p = room.localParticipant;
    const events = [
      RoomEvent.Connected,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.ActiveSpeakersChanged,
    ];
    events.forEach((ev) => room.on(ev, forceUpdate));
    if (p) {
      p.on(ParticipantEvent.TrackPublished, forceUpdate);
      p.on(ParticipantEvent.TrackUnpublished, forceUpdate);
      p.on(ParticipantEvent.TrackMuted, forceUpdate);
      p.on(ParticipantEvent.TrackUnmuted, forceUpdate);
      p.on(ParticipantEvent.IsSpeakingChanged, forceUpdate);
    }
    return () => {
      events.forEach((ev) => room.off(ev, forceUpdate));
      if (p) {
        p.off(ParticipantEvent.TrackPublished, forceUpdate);
        p.off(ParticipantEvent.TrackUnpublished, forceUpdate);
        p.off(ParticipantEvent.TrackMuted, forceUpdate);
        p.off(ParticipantEvent.TrackUnmuted, forceUpdate);
        p.off(ParticipantEvent.IsSpeakingChanged, forceUpdate);
      }
    };
  }, [room]);

  const localParticipant = room ? room.localParticipant : null;
  const camPub = localParticipant
    ? localParticipant.getTrackPublication(Track.Source.Camera)
    : undefined;
  const micPub = localParticipant
    ? localParticipant.getTrackPublication(Track.Source.Microphone)
    : undefined;

  return {
    localParticipant,
    isCameraEnabled: localParticipant ? !!localParticipant.isCameraEnabled : false,
    isMicrophoneEnabled: localParticipant
      ? !!localParticipant.isMicrophoneEnabled
      : false,
    cameraTrack: camPub,
    microphoneTrack: micPub,
  };
}

function useRemoteParticipants(options) {
  const ctxRoom = useRoomContext();
  const room = (options && options.room) || ctxRoom;
  const [participants, setParticipants] = React.useState([]);

  React.useEffect(() => {
    if (!room) return;
    const update = () => {
      setParticipants(Array.from(room.remoteParticipants.values()));
    };
    update();
    const events = [
      RoomEvent.Connected,
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.TrackPublished,
      RoomEvent.TrackUnpublished,
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.ActiveSpeakersChanged,
      RoomEvent.ParticipantMetadataChanged,
    ];
    events.forEach((ev) => room.on(ev, update));
    return () => {
      events.forEach((ev) => room.off(ev, update));
    };
  }, [room]);

  return participants;
}

function useParticipantTracks(sources, participantIdentity) {
  const room = useRoomContext();
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);

  const participant = React.useMemo(() => {
    if (!room || !participantIdentity) return null;
    if (
      room.localParticipant &&
      room.localParticipant.identity === participantIdentity
    ) {
      return room.localParticipant;
    }
    return room.remoteParticipants.get(participantIdentity) || null;
  }, [room, participantIdentity]);

  React.useEffect(() => {
    if (!room) return;
    const events = [
      RoomEvent.TrackPublished,
      RoomEvent.TrackUnpublished,
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
    ];
    events.forEach((ev) => room.on(ev, forceUpdate));
    if (participant) {
      const pEvents = [
        ParticipantEvent.TrackPublished,
        ParticipantEvent.TrackUnpublished,
        ParticipantEvent.TrackSubscribed,
        ParticipantEvent.TrackUnsubscribed,
        ParticipantEvent.LocalTrackPublished,
        ParticipantEvent.LocalTrackUnpublished,
        ParticipantEvent.TrackMuted,
        ParticipantEvent.TrackUnmuted,
      ];
      pEvents.forEach((ev) => participant.on(ev, forceUpdate));
      return () => {
        events.forEach((ev) => room.off(ev, forceUpdate));
        pEvents.forEach((ev) => participant.off(ev, forceUpdate));
      };
    }
    return () => {
      events.forEach((ev) => room.off(ev, forceUpdate));
    };
  }, [room, participant]);

  if (!participant) return [];
  const result = [];
  const pubMap = participant.trackPublications;
  if (pubMap) {
    pubMap.forEach((publication) => {
      if (!sources || sources.length === 0 || sources.includes(publication.source)) {
        result.push({
          participant,
          publication,
          source: publication.source,
        });
      }
    });
  }
  return result;
}

function VideoView({ videoTrack, objectFit = "cover", mirror = false, style }) {
  const videoRef = React.useRef(null);

  React.useEffect(() => {
    const el = videoRef.current;
    if (!el || !videoTrack) return;

    if (typeof videoTrack.attach === "function") {
      videoTrack.attach(el);
    } else if (videoTrack.mediaStreamTrack && typeof MediaStream !== "undefined") {
      el.srcObject = new MediaStream([videoTrack.mediaStreamTrack]);
      el.play().catch(() => {});
    } else if (typeof MediaStream !== "undefined") {
      try {
        el.srcObject = new MediaStream([videoTrack]);
        el.play().catch(() => {});
      } catch {}
    }

    return () => {
      if (typeof videoTrack.detach === "function") {
        try {
          videoTrack.detach(el);
        } catch {}
      } else if (el) {
        el.srcObject = null;
      }
    };
  }, [videoTrack]);

  return React.createElement("video", {
    ref: videoRef,
    autoPlay: true,
    playsInline: true,
    muted: true,
    style: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      width: "100%",
      height: "100%",
      objectFit,
      transform: mirror ? "scaleX(-1)" : "none",
      ...(style || {}),
    },
  });
}

function VideoTrack({ trackRef, objectFit = "cover", mirror = false, style }) {
  const videoTrack =
    trackRef && trackRef.publication ? trackRef.publication.videoTrack : undefined;
  return React.createElement(VideoView, {
    videoTrack,
    objectFit,
    mirror,
    style,
  });
}

module.exports = {
  registerGlobals,
  AudioSession,
  AndroidAudioTypePresets,
  LiveKitRoom,
  VideoView,
  VideoTrack,
  useRoomContext,
  useConnectionState,
  useLocalParticipant,
  useRemoteParticipants,
  useParticipantTracks,
};
