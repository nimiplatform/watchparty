import React, { useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Divider,
  Group,
  Modal,
  ScrollArea,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import {
  IconBroadcast,
  IconCopy,
  IconPlugConnected,
  IconPlugOff,
  IconSend,
  IconUsers,
} from "@tabler/icons-react";
import type { ChatMessage, RoomUser, StringDict } from "../../server/types";
import type { EmbeddedServerInfo } from "../sync/watchPartySocket";

export interface LiveSyncModalProps {
  readonly opened: boolean;
  readonly onClose: () => void;
  readonly serverInfo: EmbeddedServerInfo | null;
  readonly connected: boolean;
  readonly activeRoomName: string | null;
  readonly activeServerOrigin: string;
  readonly displayName: string;
  readonly roster: readonly RoomUser[];
  readonly nameMap: StringDict;
  readonly chatMessages: readonly ChatMessage[];
  readonly syncError: string | null;
  readonly busy: boolean;
  readonly onChangeDisplayName: (name: string) => void;
  readonly onCreateAndJoinRoom: (serverOrigin: string, customRoomName: string) => void;
  readonly onJoinRoom: (serverOrigin: string, roomName: string) => void;
  readonly onLeaveRoom: () => void;
  readonly onToggleLanMode: (enabled: boolean) => void;
  readonly onSendChat: (text: string) => void;
}

export const LiveSyncModal: React.FC<LiveSyncModalProps> = ({
  opened,
  onClose,
  serverInfo,
  connected,
  activeRoomName,
  activeServerOrigin,
  displayName,
  roster,
  nameMap,
  chatMessages,
  syncError,
  busy,
  onChangeDisplayName,
  onCreateAndJoinRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleLanMode,
  onSendChat,
}) => {
  const [serverInput, setServerInput] = useState(
    activeServerOrigin || serverInfo?.origin || "http://127.0.0.1:8080",
  );
  const [roomInput, setRoomInput] = useState(activeRoomName ?? "");
  const [chatInput, setChatInput] = useState("");
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const effectiveServerOrigin = serverInput.trim() || serverInfo?.origin || "";

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedUrl(text);
      window.setTimeout(() => setCopiedUrl(null), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleSendChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput);
    setChatInput("");
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={
        <Group gap="xs">
          <IconBroadcast size={18} />
          <Text fw={700} size="sm">
            Live WatchParty Sync (Express + Socket.IO)
          </Text>
          {connected && activeRoomName && (
            <Badge color="teal" size="xs" variant="filled">
              LIVE · {roster.length} online
            </Badge>
          )}
        </Group>
      }
      size="lg"
      centered
    >
      <Stack gap="md">
        {serverInfo && (
          <Stack
            gap="xs"
            p="xs"
            style={{
              borderRadius: 8,
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <Group justify="space-between" wrap="nowrap">
              <div>
                <Text size="xs" fw={600}>
                  Embedded WatchParty Server
                </Text>
                <Text size="xs" c="dimmed" ff="monospace">
                  {serverInfo.origin} · {serverInfo.roomCount} active room(s)
                </Text>
              </div>
              <Switch
                size="xs"
                label="LAN Host (0.0.0.0)"
                checked={serverInfo.lanEnabled}
                disabled={busy}
                onChange={(e) => onToggleLanMode(e.currentTarget.checked)}
              />
            </Group>
            {serverInfo.lanEnabled && serverInfo.lanUrls.length > 0 && activeRoomName && (
              <Stack gap={4}>
                <Text size="xs" c="dimmed">
                  Join from a second device on your local network:
                </Text>
                {serverInfo.lanUrls.map((url) => {
                  const joinUrl = `${url}/?room=${encodeURIComponent(activeRoomName)}`;
                  return (
                    <Group key={url} justify="space-between" gap="xs">
                      <Text size="xs" ff="monospace" truncate>
                        {joinUrl}
                      </Text>
                      <Button
                        size="compact-xs"
                        variant="subtle"
                        leftSection={<IconCopy size={12} />}
                        onClick={() => void handleCopy(joinUrl)}
                      >
                        {copiedUrl === joinUrl ? "Copied" : "Copy"}
                      </Button>
                    </Group>
                  );
                })}
              </Stack>
            )}
          </Stack>
        )}

        {syncError && (
          <Alert color="red" variant="light" title="Sync Error">
            {syncError}
          </Alert>
        )}

        <Group grow align="end">
          <TextInput
            label="Your display name"
            placeholder="e.g. Cinema Host"
            size="xs"
            value={displayName}
            onChange={(e) => onChangeDisplayName(e.currentTarget.value)}
            data-testid="live-sync-name-input"
          />
          <TextInput
            label="WatchParty Server URL"
            placeholder={serverInfo?.origin || "http://127.0.0.1:8080"}
            size="xs"
            value={serverInput}
            onChange={(e) => setServerInput(e.currentTarget.value)}
            data-testid="live-sync-server-input"
          />
        </Group>

        {!connected ? (
          <Group align="end" wrap="nowrap">
            <TextInput
              style={{ flex: 1 }}
              label="Room slug (leave blank to auto-generate)"
              placeholder="e.g. curious-otter-runs"
              size="xs"
              value={roomInput}
              onChange={(e) => setRoomInput(e.currentTarget.value)}
              data-testid="live-sync-room-input"
            />
            <Button
              size="xs"
              variant="filled"
              color="blue"
              loading={busy}
              leftSection={<IconPlugConnected size={14} />}
              data-testid="live-sync-create-btn"
              onClick={() => onCreateAndJoinRoom(effectiveServerOrigin, roomInput)}
            >
              Create Room
            </Button>
            <Button
              size="xs"
              variant="light"
              color="teal"
              loading={busy}
              disabled={!roomInput.trim()}
              data-testid="live-sync-join-btn"
              onClick={() => onJoinRoom(effectiveServerOrigin, roomInput.trim())}
            >
              Join
            </Button>
          </Group>
        ) : (
          <>
            <Group justify="space-between">
              <Group gap="xs">
                <Badge color="blue" variant="light" size="md">
                  Room: {activeRoomName}
                </Badge>
                <Badge
                  color="gray"
                  variant="outline"
                  leftSection={<IconUsers size={12} />}
                >
                  {roster.map((u) => nameMap[u.id] || u.id.slice(0, 6)).join(", ") || "Connected"}
                </Badge>
              </Group>
              <Button
                size="xs"
                variant="light"
                color="red"
                leftSection={<IconPlugOff size={14} />}
                onClick={onLeaveRoom}
                data-testid="live-sync-leave-btn"
              >
                Leave Room
              </Button>
            </Group>

            <Divider label="Live Room Chat & Playback Events" labelPosition="left" />

            <ScrollArea h={180} type="auto" offsetScrollbars>
              <Stack gap={6}>
                {chatMessages.length === 0 ? (
                  <Text size="xs" c="dimmed">
                    Play, pause, seek, or send a message to sync across connected devices.
                  </Text>
                ) : (
                  chatMessages.map((msg, idx) => {
                    const sender = nameMap[msg.id] || msg.id.slice(0, 8) || "System";
                    return (
                      <div key={`${msg.timestamp}-${idx}`} style={{ fontSize: 12 }}>
                        <Text span fw={600} c={msg.cmd ? "dimmed" : "blue.3"}>
                          {sender}
                        </Text>{" "}
                        {msg.cmd ? (
                          <Text span c="dimmed" fs="italic">
                            [{msg.cmd}] {msg.msg}
                          </Text>
                        ) : (
                          <Text span>{msg.msg}</Text>
                        )}
                      </div>
                    );
                  })
                )}
              </Stack>
            </ScrollArea>

            <form onSubmit={handleSendChatSubmit}>
              <Group gap="xs" wrap="nowrap">
                <TextInput
                  style={{ flex: 1 }}
                  size="xs"
                  placeholder="Send a live chat message to the room..."
                  value={chatInput}
                  onChange={(e) => setChatInput(e.currentTarget.value)}
                  data-testid="live-sync-chat-input"
                />
                <Button
                  type="submit"
                  size="xs"
                  leftSection={<IconSend size={13} />}
                  data-testid="live-sync-chat-send-btn"
                >
                  Send
                </Button>
              </Group>
            </form>
          </>
        )}
      </Stack>
    </Modal>
  );
};
