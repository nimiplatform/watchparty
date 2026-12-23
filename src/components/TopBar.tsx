import React, { useState } from "react";
import {
  ActionIcon,
  Button,
  Group,
  Menu,
  Modal,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconBroadcast,
  IconChevronDown,
  IconDatabaseExport,
  IconDatabaseImport,
  IconDoorEnter,
  IconFileUpload,
  IconPlus,
  IconRefresh,
  IconSparkles,
  IconSubtask,
  IconTrash,
  IconVideoPlus,
} from "@tabler/icons-react";
import type { ScreeningRoom } from "../types/screening";

interface TopBarProps {
  readonly rooms: readonly ScreeningRoom[];
  readonly activeRoom: ScreeningRoom;
  readonly aiPanelOpen: boolean;
  readonly liveSyncConnected: boolean;
  readonly liveSyncPeerCount: number;
  readonly onOpenLiveSync: () => void;
  readonly onSelectRoom: (roomId: string) => void;
  readonly onCreateRoom: (name: string, description: string) => void;
  readonly onDeleteRoom: (roomId: string) => void;
  readonly onOpenVideoPicker: () => void;
  readonly onOpenSubtitlePicker: () => void;
  readonly onExportJson: () => void;
  readonly onImportJsonPicker: () => void;
  readonly onResetDemo: () => void;
  readonly onToggleAiPanel: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  rooms,
  activeRoom,
  aiPanelOpen,
  liveSyncConnected,
  liveSyncPeerCount,
  onOpenLiveSync,
  onSelectRoom,
  onCreateRoom,
  onDeleteRoom,
  onOpenVideoPicker,
  onOpenSubtitlePicker,
  onExportJson,
  onImportJsonPicker,
  onResetDemo,
  onToggleAiPanel,
}) => {
  const [newRoomModalOpen, setNewRoomModalOpen] = useState(false);
  const [roomName, setRoomName] = useState("");
  const [roomDescription, setRoomDescription] = useState("");

  const handleSubmitNewRoom = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateRoom(roomName || "New Screening Room", roomDescription);
    setRoomName("");
    setRoomDescription("");
    setNewRoomModalOpen(false);
  };

  return (
    <>
      <header className="wp-topbar">
        <Group gap="md" wrap="nowrap">
          <div className="wp-brand">
            <img
              src="./logo192.png"
              alt="WatchParty"
              width={32}
              height={32}
              style={{ borderRadius: "50%" }}
            />
            <div>
              <div className="wp-brand-title">
                <span className="wp-brand-watch">WATCH</span>
                <span className="wp-brand-party">PARTY</span>
              </div>
              <Text size="10px" c="dimmed" lh={1.1}>
                Screening Room &amp; Film Club
              </Text>
            </div>
          </div>

          <Menu shadow="md" width={270} position="bottom-start">
            <Menu.Target>
              <Button
                variant="subtle"
                color="gray"
                size="xs"
                data-testid="room-selector"
                leftSection={<IconDoorEnter size={15} />}
                rightSection={<IconChevronDown size={14} />}
                style={{
                  border: "1px solid rgba(255,255,255,0.1)",
                  color: "#eef1f6",
                }}
              >
                {activeRoom.name}
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>Screening Rooms ({rooms.length})</Menu.Label>
              {rooms.map((room) => (
                <Menu.Item
                  key={room.id}
                  onClick={() => onSelectRoom(room.id)}
                  rightSection={
                    rooms.length > 1 ? (
                      <ActionIcon
                        size="xs"
                        variant="subtle"
                        color="red"
                        aria-label={`Delete ${room.name}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          onDeleteRoom(room.id);
                        }}
                      >
                        <IconTrash size={12} />
                      </ActionIcon>
                    ) : null
                  }
                  style={{
                    fontWeight: room.id === activeRoom.id ? 700 : 400,
                  }}
                >
                  <div>
                    <Text size="sm" lh={1.2}>
                      {room.name}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {room.playlist.length} videos · {room.notes.length} notes
                    </Text>
                  </div>
                </Menu.Item>
              ))}
              <Menu.Divider />
              <Menu.Item
                leftSection={<IconPlus size={14} />}
                onClick={() => setNewRoomModalOpen(true)}
                data-testid="new-room-menu-item"
              >
                New Screening Room
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>

        <Group gap="xs" wrap="nowrap">
          <Tooltip label="Open a local video file (.mp4, .webm, .mov)">
            <Button
              size="xs"
              variant="light"
              color="blue"
              data-testid="open-video-btn"
              leftSection={<IconVideoPlus size={15} />}
              onClick={onOpenVideoPicker}
            >
              Open Video
            </Button>
          </Tooltip>

          <Tooltip label="Import local .srt or .vtt subtitles">
            <Button
              size="xs"
              variant="light"
              color="grape"
              data-testid="import-subtitles-btn"
              leftSection={<IconFileUpload size={15} />}
              onClick={onOpenSubtitlePicker}
            >
              Import SRT/VTT
            </Button>
          </Tooltip>

          <Menu shadow="md" width={220} position="bottom-end">
            <Menu.Target>
              <Button
                size="xs"
                variant="subtle"
                color="gray"
                data-testid="backup-menu-btn"
                leftSection={<IconSubtask size={15} />}
                rightSection={<IconChevronDown size={13} />}
              >
                Room Data
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>Local Backup</Menu.Label>
              <Menu.Item
                leftSection={<IconDatabaseExport size={14} />}
                onClick={onExportJson}
                data-testid="export-json-btn"
              >
                Export Rooms JSON
              </Menu.Item>
              <Menu.Item
                leftSection={<IconDatabaseImport size={14} />}
                onClick={onImportJsonPicker}
                data-testid="import-json-btn"
              >
                Import Rooms JSON
              </Menu.Item>
              <Menu.Divider />
              <Menu.Item
                leftSection={<IconRefresh size={14} />}
                color="orange"
                onClick={onResetDemo}
              >
                Restore Demo Screenings
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>

          <Tooltip label="Host or join a real-time multi-device WatchParty Socket.IO sync room">
            <Button
              size="xs"
              variant={liveSyncConnected ? "filled" : "light"}
              color={liveSyncConnected ? "green" : "cyan"}
              data-testid="live-sync-btn"
              leftSection={<IconBroadcast size={15} />}
              onClick={onOpenLiveSync}
            >
              {liveSyncConnected ? `Live (${liveSyncPeerCount})` : "Live Sync"}
            </Button>
          </Tooltip>

          <Button
            size="xs"
            variant={aiPanelOpen ? "filled" : "light"}
            color="teal"
            data-testid="nimi-watchparty-ai-btn"
            leftSection={<IconSparkles size={15} />}
            onClick={onToggleAiPanel}
          >
            AI Film Companion
          </Button>
        </Group>
      </header>

      <Modal
        opened={newRoomModalOpen}
        onClose={() => setNewRoomModalOpen(false)}
        title="Create Screening Room"
        centered
        size="sm"
      >
        <form onSubmit={handleSubmitNewRoom}>
          <Stack gap="sm">
            <TextInput
              label="Room name"
              placeholder="e.g. Friday Noir Club"
              value={roomName}
              onChange={(e) => setRoomName(e.currentTarget.value)}
              data-testid="new-room-name-input"
              required
              autoFocus
            />
            <TextInput
              label="Description"
              placeholder="Optional theme or screening notes"
              value={roomDescription}
              onChange={(e) => setRoomDescription(e.currentTarget.value)}
            />
            <Group justify="flex-end" mt="xs">
              <Button
                variant="subtle"
                color="gray"
                onClick={() => setNewRoomModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" data-testid="create-room-submit-btn">
                Create Room
              </Button>
            </Group>
          </Stack>
        </form>
      </Modal>
    </>
  );
};
