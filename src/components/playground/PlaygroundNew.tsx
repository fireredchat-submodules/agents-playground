"use client";

import { v4 as uuidv4 } from 'uuid';
import { ChatMessageType } from "@/components/chat/ChatTile";
import { useConfig } from "@/hooks/useConfig";
import {
    BarVisualizer,
    useConnectionState,
    useDataChannel,
    useLocalParticipant,
    useRoomInfo,
    useTracks,
    useVoiceAssistant,
    useRoomContext,
} from "@livekit/components-react";
import { ConnectionState, LocalParticipant, Track } from "livekit-client";
import { ReactNode, useCallback, useEffect, useMemo, useState } from "react";

export interface PlaygroundMeta {
    name: string;
    value: string;
}

export interface PlaygroundProps {
    logo?: ReactNode;
    themeColors: string[];
    onConnect: (connect: boolean, opts?: { token: string; url: string }, room_name?: string) => void;
}

interface Contact {
    id: string;
    name: string;
    avatar?: string;
    status: 'online' | 'offline' | 'busy';
    lastSeen?: Date;
    alias: string;
}

type CallState = 'contacts' | 'connecting' | 'connected' | 'disconnected';

export default function Playground({
                                       logo,
                                       themeColors,
                                       onConnect,
                                   }: PlaygroundProps) {
    const { config, setUserSettings } = useConfig();
    const { name } = useRoomInfo();
    const [transcripts, setTranscripts] = useState<ChatMessageType[]>([]);
    const { localParticipant } = useLocalParticipant();

    const voiceAssistant = useVoiceAssistant();

    const roomState = useConnectionState();
    const tracks = useTracks();
    const room = useRoomContext();

    const [rpcMethod, setRpcMethod] = useState("");
    const [rpcPayload, setRpcPayload] = useState("");
    const [showRpc, setShowRpc] = useState(false);

    // 通话相关状态
    const [callState, setCallState] = useState<CallState>('contacts');
    const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
    const [callDuration, setCallDuration] = useState(0);
    const [isMuted, setIsMuted] = useState(false);
    const [callStartTime, setCallStartTime] = useState<Date | null>(null);

    // 联系人数据 - Memoized to prevent re-creation
    const contacts = useMemo<Contact[]>(() => [
        {
            id: '1',
            name: '悠悠（助手）',
            status: 'online',
            lastSeen: new Date(),
            alias: 'shasha_default',
        }
    ], []);

    // Memoized animated ping effects for connecting state
    const connectingPingEffects = useMemo(() => (
        <>
            <div 
                className="absolute inset-0 rounded-full border-4 animate-ping opacity-30"
                style={{ borderColor: '#ffb7b4' }}
            />
            <div 
                className="absolute inset-0 rounded-full border-4 animate-ping opacity-20"
                style={{ 
                    borderColor: '#ff8d8d',
                    animationDelay: '0.5s' 
                }}
            />
            <div 
                className="absolute inset-0 rounded-full border-4 animate-ping opacity-10"
                style={{ 
                    borderColor: '#ff5962',
                    animationDelay: '1s' 
                }}
            />
        </>
    ), []);

    // Memoized animated dots for connecting state
    const connectingDots = useMemo(() => (
        <div className="flex justify-center items-center gap-2 mb-12">
            <div 
                className="w-4 h-4 rounded-full animate-bounce"
                style={{ 
                    backgroundColor: '#ff8d8d',
                    animationDelay: '0ms' 
                }}
            />
            <div 
                className="w-4 h-4 rounded-full animate-bounce"
                style={{ 
                    backgroundColor: '#ff8d8d',
                    animationDelay: '150ms' 
                }}
            />
            <div 
                className="w-4 h-4 rounded-full animate-bounce"
                style={{ 
                    backgroundColor: '#ff8d8d',
                    animationDelay: '300ms' 
                }}
            />
        </div>
    ), []);

    // Memoized ping effects for connected state
    const connectedPingEffects = useMemo(() => (
        <>
            <div 
                className="absolute inset-0 rounded-full border-8 opacity-30"
                style={{ 
                    borderColor: '#ffb7b4',
                    animation: 'ping 2s cubic-bezier(0, 0, 0.2, 1) infinite'
                }}
            />
            <div 
                className="absolute inset-0 rounded-full border-8 opacity-20"
                style={{ 
                    borderColor: '#ff8d8d',
                    animation: 'ping 2s cubic-bezier(0, 0, 0.2, 1) infinite 0.5s'
                }}
            />
            <div 
                className="absolute inset-0 rounded-full border-8 opacity-10"
                style={{ 
                    borderColor: '#ff5962',
                    animation: 'ping 2s cubic-bezier(0, 0, 0.2, 1) infinite 1s'
                }}
            />
        </>
    ), []);

    // Memoized formatted duration to prevent recalculation
    const formattedDuration = useMemo(() => {
        const mins = Math.floor(callDuration / 60);
        const secs = callDuration % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }, [callDuration]);

    // 处理挂断电话
    const handleEndCall = useCallback(() => {
        setSelectedContact(null);
        onConnect(false);
    }, [onConnect]);

    // 监听房间连接状态变化
    useEffect(() => {
        let timer: NodeJS.Timeout;
        let connectingTimeout: NodeJS.Timeout;
        let connectedTimeout: NodeJS.Timeout;
        let agentTimeout: NodeJS.Timeout;

        if (roomState === ConnectionState.Connecting) {
            setCallState('connecting');
            // 设置连接超时：10秒
            connectingTimeout = setTimeout(() => {
                if (roomState === ConnectionState.Connecting) {
                    console.log('连接超时：超过10秒未连接成功，自动挂断');
                    handleEndCall();
                }
            }, 10000);
        } else if (roomState === ConnectionState.Connected) {
            if (voiceAssistant.agent) {
                setCallState('connected');
                setCallStartTime(new Date());
                // 设置通话时长超时：20分钟
                connectedTimeout = setTimeout(() => {
                    if (roomState === ConnectionState.Connected) {
                        console.log('通话超时：超过20分钟，自动挂断');
                        handleEndCall();
                    }
                }, 20 * 60 * 1000); // 20分钟
            } else {
                // 如果已连接但voiceAssistant.agent为false，10秒后挂断
                agentTimeout = setTimeout(() => {
                    if (roomState === ConnectionState.Connected && !voiceAssistant.agent) {
                        console.log('代理超时：已连接但无代理，10秒后自动挂断');
                        handleEndCall();
                    }
                }, 10000);
            }
        } else if (roomState === ConnectionState.Disconnected) {
            setCallState('contacts');
            setCallStartTime(null);
            setCallDuration(0);
        }
        return () => {
            clearTimeout(timer);
            clearTimeout(connectingTimeout);
            clearTimeout(connectedTimeout);
            clearTimeout(agentTimeout);
        }; // Cleanup to prevent memory leaks
    }, [roomState, voiceAssistant.agent, handleEndCall]);

    // 计算通话时长
    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (callState === 'connected' && callStartTime) {
            interval = setInterval(() => {
                setCallDuration(Math.floor((new Date().getTime() - callStartTime.getTime()) / 1000));
            }, 1000);
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [callState, callStartTime]);

    // 处理联系人选择和拨打
    const handleContactCall = useCallback((contact: Contact) => {
        setSelectedContact(contact);
        let newSettings = { ...config.settings };
        newSettings.room_name = `room-${uuidv4()}-${contact.alias}`;
        setUserSettings(newSettings);

        onConnect(true, undefined, newSettings.room_name);
    }, [config.settings, setUserSettings, onConnect]);

    // 处理静音
    const handleMute = useCallback(() => {
        if (localParticipant) {
            localParticipant.setMicrophoneEnabled(isMuted);
            setIsMuted(!isMuted);
        }
    }, [localParticipant, isMuted]);

    useEffect(() => {
        if (roomState === ConnectionState.Connected) {
            localParticipant.setCameraEnabled(config.settings.inputs.camera);
            localParticipant.setMicrophoneEnabled(config.settings.inputs.mic);
        }
    }, [config, localParticipant, roomState]);

    const agentVideoTrack = tracks.find(
        (trackRef) =>
            trackRef.publication.kind === Track.Kind.Video &&
            trackRef.participant.isAgent,
    );

    const localTracks = tracks.filter(
        ({ participant }) => participant instanceof LocalParticipant,
    );
    const localCameraTrack = localTracks.find(
        ({ source }) => source === Track.Source.Camera,
    );
    const localScreenTrack = localTracks.find(
        ({ source }) => source === Track.Source.ScreenShare,
    );
    const localMicTrack = localTracks.find(
        ({ source }) => source === Track.Source.Microphone,
    );

    const onDataReceived = useCallback(
        (msg: any) => {
            if (msg.topic === "transcription") {
                const decoded = JSON.parse(
                    new TextDecoder("utf-8").decode(msg.payload),
                );
                let timestamp = new Date().getTime();
                if ("timestamp" in decoded && decoded.timestamp > 0) {
                    timestamp = decoded.timestamp;
                }
                setTranscripts(prev => [
                    ...prev,
                    {
                        name: "You",
                        message: decoded.text,
                        timestamp: timestamp,
                        isSelf: true,
                    },
                ]);
            }
        },
        [],
    );

    useDataChannel(onDataReceived);

    // Memoized ContactsView component
    const ContactsView = useMemo(() => (
        <div className="w-full h-full flex flex-col select-none" style={{ backgroundColor: '#fff7f6' }}>
            {/* 标题区域 */}
            <div className="px-8 py-12 text-center" style={{ 
                background: 'linear-gradient(to right, #ff8d8d, #ff5962)' 
            }}>
                <h1 className="text-4xl font-bold text-white mb-4">通讯录</h1>
                <p className="text-xl text-white opacity-90">选择联系人开始通话</p>
            </div>

            {/* 联系人列表区域 */}
            <div className="flex-1 flex items-center justify-center p-8">
                <div className="w-full max-w-6xl">
                    <div className="grid grid-cols-1 md:grid-cols-1 lg:grid-cols-1 gap-8">
                        {contacts.map((contact) => (
                            <div
                                key={contact.id}
                                onClick={() => handleContactCall(contact)}
                                className="bg-white rounded-3xl shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105 cursor-pointer overflow-hidden"
                                style={{
                                    boxShadow: '0 10px 25px rgba(255, 178, 180, 0.3)',
                                }}
                                onMouseEnter={(e) => {
                                    e.currentTarget.style.boxShadow = '0 20px 40px rgba(255, 141, 141, 0.4)';
                                }}
                                onMouseLeave={(e) => {
                                    e.currentTarget.style.boxShadow = '0 10px 25px rgba(255, 178, 180, 0.3)';
                                }}
                            >
                                <div className="p-8 text-center" style={{ alignSelf: 'center' }}>
                                    <div 
                                        className="w-24 h-24 rounded-full flex items-center justify-center text-white font-bold text-3xl mx-auto mb-6 select-none"
                                        style={{ backgroundColor: '#ff8d8d' }}
                                    >
                                        {contact.name.charAt(0)}
                                    </div>
                                    <h3 className="text-2xl font-bold mb-2" style={{ color: '#830013' }}>
                                        {contact.name}
                                    </h3>
                                    <div 
                                        className="w-16 h-16 rounded-full flex items-center justify-center mx-auto transition-colors hover:opacity-90"
                                        style={{ backgroundColor: '#83dc96' }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.backgroundColor = '#266032';
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.backgroundColor = '#83dc96';
                                        }}
                                        // style={{ backgroundColor: '#10b981' }}
                                        // onMouseEnter={(e) => {
                                        //     e.currentTarget.style.backgroundColor = '#059669';
                                        // }}
                                        // onMouseLeave={(e) => {
                                        //     e.currentTarget.style.backgroundColor = '#10b981';
                                        // }}
                                    >
                                        <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 20 20">
                                            <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z" />
                                        </svg>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    ), [contacts, handleContactCall]);

    // Memoized ConnectingView component
    const ConnectingView = useMemo(() => (
        <div 
            className="w-full h-full flex flex-col items-center justify-center select-none"
            style={{ 
                background: 'linear-gradient(to bottom right, #fff7f6, #ffedec)' 
            }}
        >
            <div className="text-center px-8">
                <div className="mb-12">
                    <div 
                        className="w-40 h-40 rounded-full flex items-center justify-center text-white font-bold text-6xl mx-auto mb-8 relative select-none"
                        style={{ backgroundColor: '#ff8d8d' }}
                    >
                        {selectedContact?.name.charAt(0)}
                        {connectingPingEffects}
                    </div>
                    {connectingDots}
                </div>

                <button
                    onClick={handleEndCall}
                    className="w-20 h-20 rounded-full flex items-center justify-center text-white transition-all duration-200 transform hover:scale-110 shadow-lg mx-auto"
                    style={{ 
                        backgroundColor: '#ff2442',
                        boxShadow: '0 10px 25px rgba(255, 178, 180, 0.4)' 
                    }}
                    onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = '#db0030';
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = '#ff2442';
                    }}
                >
                    <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z"/>
                    </svg>
                </button>
            </div>
        </div>
    ), [selectedContact?.name, connectingPingEffects, connectingDots, handleEndCall]);

    // Memoized ConnectedView component
    const ConnectedView = useMemo(() => (
        <div 
            className="w-full h-full flex flex-col select-none"
            style={{ 
                background: 'linear-gradient(to bottom right, #fff7f6, #ffedec)' 
            }}
        >
            <div className="flex-1 flex flex-col items-center justify-center px-8">
                <div className="text-center mb-16">
                    <h2 className="text-4xl font-bold mb-2" style={{ color: '#830013' }}>
                        {selectedContact?.name} <span className="font-mono">{formattedDuration}</span>
                    </h2>
                    <p className="text-xl mb-16" style={{ color: '#a10019' }}>通话中...</p>

                    <div className="relative mb-16">
                        <div 
                            className="w-48 h-48 rounded-full flex items-center justify-center text-white font-bold text-7xl mx-auto relative select-none"
                            style={{ backgroundColor: '#ff8d8d' }}
                        >
                            {selectedContact?.name.charAt(0)}
                            {connectedPingEffects}
                        </div>
                    </div>
                </div>

                <div className="flex justify-center gap-12 mb-8">
                    <button
                        onClick={handleMute}
                        className="w-20 h-20 rounded-full flex items-center justify-center transform hover:scale-110 shadow-lg transition-all duration-200"
                        style={{
                            backgroundColor: isMuted ? '#ff2442' : '#ffffff',
                            color: isMuted ? '#ffffff' : '#830013',
                            border: isMuted ? 'none' : '2px solid #ffb7b4',
                            boxShadow: isMuted 
                                ? '0 10px 25px rgba(255, 178, 180, 0.4)' 
                                : '0 10px 25px rgba(255, 178, 180, 0.3)'
                        }}
                        onMouseEnter={(e) => {
                            if (isMuted) {
                                e.currentTarget.style.backgroundColor = '#db0030';
                            } else {
                                e.currentTarget.style.backgroundColor = '#fff7f6';
                            }
                        }}
                        onMouseLeave={(e) => {
                            if (isMuted) {
                                e.currentTarget.style.backgroundColor = '#ff2442';
                            } else {
                                e.currentTarget.style.backgroundColor = '#ffffff';
                            }
                        }}
                    >
                        <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 20 20">
                            {isMuted ? (
                                <g>
                                    <path d="M10 3a3 3 0 00-3 3v4a3 3 0 006 0V6a3 3 0 00-3-3z"/>
                                    <path d="M5.5 8.5a.5.5 0 01.5.5v1a4 4 0 004 4 4 4 0 004-4V9a.5.5 0 011 0v1a5 5 0 01-4.5 4.975V16.5h2a.5.5 0 010 1h-5a.5.5 0 010-1h2v-1.525A5 5 0 015 10V9a.5.5 0 01.5-.5z"/>
                                    <path stroke="currentColor" strokeLinecap="round" strokeWidth="2" d="M3 3l14 14"/>
                                </g>
                            ) : (
                                <g>
                                    <path d="M10 3a3 3 0 00-3 3v4a3 3 0 006 0V6a3 3 0 00-3-3z"/>
                                    <path d="M5.5 8.5a.5.5 0 01.5.5v1a4 4 0 004 4 4 4 0 004-4V9a.5.5 0 011 0v1a5 5 0 01-4.5 4.975V16.5h2a.5.5 0 010 1h-5a.5.5 0 010-1h2v-1.525A5 5 0 015 10V9a.5.5 0 01.5-.5z"/>
                                </g>
                            )}
                        </svg>
                    </button>

                    <button
                        onClick={handleEndCall}
                        className="w-20 h-20 rounded-full flex items-center justify-center text-white transform hover:scale-110 shadow-lg transition-all duration-200"
                        style={{ 
                            backgroundColor: '#ff2442',
                            boxShadow: '0 10px 25px rgba(255, 178, 180, 0.4)' 
                        }}
                        onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#db0030';
                        }}
                        onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = '#ff2442';
                        }}
                    >
                        <svg className="w-8 h-8" fill="currentColor" viewBox="0 0 20 20">
                            <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z"/>
                        </svg>
                    </button>
                </div>
            </div>

            <div className="hidden">
                {voiceAssistant.audioTrack && (
                    <BarVisualizer
                        state={voiceAssistant.state}
                        trackRef={voiceAssistant.audioTrack}
                        barCount={5}
                        options={{ minHeight: 20 }}
                    />
                )}
            </div>
        </div>
    ), [selectedContact?.name, formattedDuration, connectedPingEffects, handleMute, handleEndCall, isMuted, voiceAssistant.audioTrack, voiceAssistant.state]);

    // Memoized view renderer
    const currentView = useMemo(() => {
        switch (callState) {
            case 'contacts':
                return ContactsView;
            case 'connecting':
                return ConnectingView;
            case 'connected':
                return ConnectedView;
            default:
                return ContactsView;
        }
    }, [callState, ContactsView, ConnectingView, ConnectedView]);

    useEffect(() => {
        document.body.style.setProperty(
            "--lk-theme-color",
            "#ff5962",
        );
        document.body.style.setProperty(
            "--lk-drop-shadow",
            "#ff5962 0px 0px 18px",
        );
    }, []);

    const handleRpcCall = useCallback(async () => {
        if (!voiceAssistant.agent || !room) {
            throw new Error("No agent or room available");
        }

        const response = await room.localParticipant.performRpc({
            destinationIdentity: voiceAssistant.agent.identity,
            method: rpcMethod,
            payload: rpcPayload,
        });
        return response;
    }, [room, rpcMethod, rpcPayload, voiceAssistant.agent]);

    return (
        <div className="w-full h-full select-none">
            {currentView}
        </div>
    );
}
