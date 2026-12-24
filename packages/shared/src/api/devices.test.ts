// Devices, the data home and GET me (local-first design §5.4, §8, §9.1).
import { describe, expect, it } from "vitest";
import {
  DEVICE_LABEL_MAX,
  deviceRegisterRequestSchema,
  deviceSchema,
  deviceUpdateRequestSchema,
} from "./devices";
import { meResponseSchema } from "./me";
import { pocketInfoSchema, syncModeRequestSchema } from "./pocket";

const KEY = `${"A".repeat(42)}Q`; // 32 bytes
const ID = "01938a6e-7c1a-7d3e-9f00-1234567890ab";
const ID2 = "01938a6e-7c1a-7d3e-9f00-1234567890ac";
const device = {
  id: ID,
  platform: "android",
  label: "Pixel 8",
  publicKey: KEY,
  appVersion: "1.0.0 (1119)",
  createdAt: "2026-12-11T10:00:00.000Z",
  lastSeenAt: "2026-12-12T10:00:00.000Z",
  revokedAt: null,
};
const home = {
  id: ID,
  platform: "android",
  label: "Pixel 8",
  lastSeenAt: "2026-12-10T10:00:00.000Z",
};

describe("devices", () => {
  it("a device: platform, label, X25519 public key, dates", () => {
    expect(deviceSchema.parse(device)).toEqual(device);
    expect(deviceSchema.safeParse({ ...device, platform: "ios" }).success).toBe(
      false,
    );
    expect(
      deviceSchema.safeParse({ ...device, publicKey: "AAAA" }).success,
    ).toBe(false);
    expect(
      deviceSchema.safeParse({ ...device, revokedAt: "hier" }).success,
    ).toBe(false);
  });

  it("register: the app version defaults to null; the label is trimmed and 1–60 characters", () => {
    const req = deviceRegisterRequestSchema.parse({
      platform: "web",
      label: "  Firefox sur Mac ",
      publicKey: KEY,
    });
    expect(req).toEqual({
      platform: "web",
      label: "Firefox sur Mac",
      publicKey: KEY,
      appVersion: null,
    });
    const tooLong = deviceRegisterRequestSchema.safeParse({
      platform: "web",
      label: "x".repeat(DEVICE_LABEL_MAX + 1),
      publicKey: KEY,
    });
    expect(tooLong.error?.issues[0]?.message).toBe("60 caractères au maximum");
    expect(
      deviceRegisterRequestSchema.safeParse({
        platform: "web",
        label: "   ",
        publicKey: KEY,
      }).success,
    ).toBe(false);
  });

  it("update: only the label", () => {
    expect(deviceUpdateRequestSchema.parse({ label: "Pixel 6" })).toEqual({
      label: "Pixel 6",
    });
    expect(deviceUpdateRequestSchema.safeParse({ label: "" }).success).toBe(
      false,
    );
    expect(deviceUpdateRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe("the data home", () => {
  const cloud = {
    id: ID2,
    syncMode: "cloud",
    homeDevice: null,
    keyEpoch: 1,
    pendingKeyEpoch: null,
  };

  it("a Pocket has a home device only with sync off, where it may have none", () => {
    expect(pocketInfoSchema.parse(cloud)).toEqual(cloud);
    const local = { ...cloud, syncMode: "local", homeDevice: home };
    expect(pocketInfoSchema.parse(local)).toEqual(local);
    expect(
      pocketInfoSchema.safeParse({ ...cloud, homeDevice: home }).success,
    ).toBe(false);
    const homeless = { ...cloud, syncMode: "local" };
    expect(pocketInfoSchema.parse(homeless)).toEqual(homeless);
    expect(pocketInfoSchema.safeParse({ ...cloud, keyEpoch: 0 }).success).toBe(
      false,
    );
    expect(
      pocketInfoSchema.safeParse({ ...cloud, pendingKeyEpoch: 2 }).success,
    ).toBe(true);
  });

  it("sync-mode: on, or off with the device that keeps the data", () => {
    expect(syncModeRequestSchema.parse({ mode: "cloud" })).toEqual({
      mode: "cloud",
    });
    expect(
      syncModeRequestSchema.parse({ mode: "local", homeDeviceId: ID }),
    ).toEqual({ mode: "local", homeDeviceId: ID });
    expect(syncModeRequestSchema.safeParse({ mode: "local" }).success).toBe(
      false,
    );
    expect(syncModeRequestSchema.safeParse({ mode: "off" }).success).toBe(
      false,
    );
  });

  it("GET me: user, Pocket, devices and this session's device", () => {
    const me = {
      user: { id: ID2, name: "M", email: "owner@example.fr", pictureUrl: null },
      pocket: cloud,
      devices: [device],
      deviceId: ID,
    };
    expect(meResponseSchema.parse(me)).toEqual(me);
    const stopped = {
      ...device,
      stoppedAt: device.lastSeenAt,
      caughtUp: false,
    };
    expect(
      meResponseSchema.parse({ ...me, devices: [stopped] }).devices,
    ).toEqual([stopped]);
    expect(
      meResponseSchema.parse({ ...me, deviceId: null }).deviceId,
    ).toBeNull();
    expect(
      meResponseSchema.safeParse({ ...me, devices: undefined }).success,
    ).toBe(false);
    expect(
      meResponseSchema.safeParse({ ...me, pocket: { ...cloud, syncMode: "x" } })
        .success,
    ).toBe(false);
  });
});
