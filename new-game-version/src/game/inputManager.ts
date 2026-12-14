import {
  DEFAULT_SETTINGS,
  DeviceNotification,
  GameSettings,
  InputDeviceType,
  JoinedDeviceSlot,
  MenuNavEvent,
  isTouchPrimaryDevice,
} from './types';

export const PLAYER_SLOT_COLORS = ['#38bdf8', '#f59e0b', '#34d399', '#f472b6'];

export interface PlayerInputFrame {
  moveForward: number; // -1..1
  moveRight: number; // -1..1
  lookYawDelta: number; // radians delta this frame
  lookPitchDelta: number; // radians delta this frame
  fireHeld: boolean;
  fireJust: boolean;
  aimHeld: boolean;
  interactJust: boolean;
  reloadJust: boolean;
  flashlightJust: boolean;
  jumpJust: boolean;
  cycleWeaponJust: boolean;
  directSlotIndex: number | null; // 0, 1, 2
  swapSlotJust: boolean; // swap active item with next slot
  swapTargetSlot: number | null; // Shift+1..3 moves/swaps active item to target slot
  cycleSlotJust: number; // -1, 0, +1
  useItemJust: boolean;
  dropItemJust: boolean;
}

export type TouchActionButton =
  | 'fire'
  | 'aim'
  | 'interact'
  | 'reload'
  | 'flashlight'
  | 'jump'
  | 'cycleWeapon'
  | 'swapSlot'
  | 'dropItem';

interface InternalSlot {
  slotIndex: number;
  deviceId: string;
  deviceType: InputDeviceType;
  deviceName: string;
  gamepadIndex: number | null;
  gamepadSignature: string | null;
  connected: boolean;
  prevButtons: boolean[];
}

export class DynamicInputManager {
  private slots: InternalSlot[] = [];
  private notifications: DeviceNotification[] = [];
  private nextNotifId = 1;

  private heldKeys = new Set<string>();
  private justPressedKeys = new Set<string>();
  private padRejoinBlockUntilRelease = new Set<number>();
  private mouseLeftHeld = false;
  private mouseLeftJust = false;
  private mouseRightHeld = false;
  private mouseWheelDir = 0;
  private mouseDeltaX = 0;
  private mouseDeltaY = 0;

  // Multi-touch state for mobile portrait / touch screens
  private activeInputMode: InputDeviceType = isTouchPrimaryDevice() ? 'touch' : 'keyboard_mouse';
  private lastTouchTimestamp = 0;
  private touchMoveForward = 0;
  private touchMoveRight = 0;
  private touchLookDeltaX = 0;
  private touchLookDeltaY = 0;
  private touchHeld = new Set<TouchActionButton>();
  private touchJust = new Set<TouchActionButton>();
  private touchDirectSlot: number | null = null;

  private prevMenuPadState = new Map<
    number,
    {
      up: boolean;
      down: boolean;
      left: boolean;
      right: boolean;
      a: boolean;
      b: boolean;
      start: boolean;
      repeatTimer: number;
      prevPingBtns: boolean[];
      lastStickPingAt: number;
    }
  >();
  private menuOrPaused = true;
  private puzzleDeviceSlotIndex: number | null = null;
  private menuListeners = new Set<(ev: MenuNavEvent) => void>();
  private changeListeners = new Set<() => void>();
  private pingListeners = new Set<(deviceId: string) => void>();
  private activeMatchSlotIndices: number[] | null = null;
  private manuallyRemovedPrimaryTypes = new Set<'keyboard_mouse' | 'touch'>();
  private settings: GameSettings = {
    ...DEFAULT_SETTINGS,
    keybinds: { ...DEFAULT_SETTINGS.keybinds },
  };
  private canvasEl: HTMLElement | null = null;
  private pointerLocked = false;
  private allowJoining = true;
  private disposed = false;

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('touchstart', this.onGlobalTouchStart, { passive: true });
    window.addEventListener('gamepadconnected', this.onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
  }

  public attachCanvas(canvas: HTMLElement): void {
    this.canvasEl = canvas;
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  public setSettings(settings: GameSettings): void {
    this.settings = { ...settings, keybinds: { ...settings.keybinds } };
  }

  public setAllowJoining(allow: boolean): void {
    this.allowJoining = allow;
  }

  public setActiveMatchSlotIndices(slotIndices: number[] | null): void {
    this.activeMatchSlotIndices = slotIndices ? [...slotIndices] : null;
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  public getActiveInputMode(): InputDeviceType {
    return this.activeInputMode;
  }

  public requestPointerLock(): void {
    if (!this.canvasEl || this.activeInputMode === 'touch') return;
    const kbSlot = this.slots.find((s) => s.deviceType === 'keyboard_mouse');
    if (!kbSlot) return;
    if (
      this.activeMatchSlotIndices &&
      !this.activeMatchSlotIndices.includes(kbSlot.slotIndex)
    ) {
      return;
    }
    try {
      this.canvasEl.requestPointerLock();
    } catch {
      // Ignore in automated browsers or mobile
    }
  }

  public releasePointerLock(): void {
    if (document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
  }

  public onMenuNav(cb: (ev: MenuNavEvent) => void): () => void {
    this.menuListeners.add(cb);
    return () => this.menuListeners.delete(cb);
  }

  public onChange(cb: () => void): () => void {
    this.changeListeners.add(cb);
    return () => this.changeListeners.delete(cb);
  }

  public onDevicePing(cb: (deviceId: string) => void): () => void {
    this.pingListeners.add(cb);
    return () => this.pingListeners.delete(cb);
  }

  private emitPing(deviceId: string): void {
    this.pingListeners.forEach((cb) => cb(deviceId));
  }

  private emitChange(): void {
    this.changeListeners.forEach((cb) => cb());
  }

  private emitMenu(ev: MenuNavEvent): void {
    this.menuListeners.forEach((cb) => cb(ev));
  }

  public pushNotification(message: string, tone: DeviceNotification['tone'] = 'info'): void {
    const id = this.nextNotifId++;
    this.notifications.push({ id, message, tone });
    if (this.notifications.length > 4) this.notifications.shift();
    this.emitChange();
    window.setTimeout(() => {
      const before = this.notifications.length;
      this.notifications = this.notifications.filter((n) => n.id !== id);
      if (this.notifications.length !== before) {
        this.emitChange();
      }
    }, 4000);
  }

  public getNotifications(): DeviceNotification[] {
    return [...this.notifications];
  }

  public getJoinedSlots(): JoinedDeviceSlot[] {
    return this.slots.map((s) => ({
      slotIndex: s.slotIndex,
      playerLabel: `P${s.slotIndex + 1}`,
      color: PLAYER_SLOT_COLORS[s.slotIndex],
      deviceId: s.deviceId,
      deviceType: s.deviceType,
      deviceName: s.deviceName,
      connected: s.connected,
    }));
  }

  public getSlotCount(): number {
    return this.slots.length;
  }

  public ensureAtLeastOnePrimaryPlayer(): void {
    if (this.slots.length === 0) {
      if (this.activeInputMode === 'touch') {
        this.registerPrimaryTouchOrKb('touch');
      } else {
        this.registerPrimaryTouchOrKb('keyboard_mouse');
      }
    }
  }

  private activateInputMode(mode: InputDeviceType): void {
    if (this.activeInputMode !== mode) {
      this.activeInputMode = mode;
      if (mode === 'touch') {
        this.releasePointerLock();
      }
      this.emitChange();
    }
  }

  private registerPrimaryTouchOrKb(
    mode: 'touch' | 'keyboard_mouse',
    bypassManualBlock = false
  ): InternalSlot | null {
    const devName = mode === 'touch' ? 'Touchscreen' : 'Keyboard & Mouse';
    const existingSame = this.slots.find((s) => s.deviceType === mode);
    if (existingSame) {
      return existingSame;
    }

    if (!this.allowJoining) return null;
    if (!bypassManualBlock && this.manuallyRemovedPrimaryTypes.has(mode)) {
      return null;
    }

    const existingPrimary = this.slots.find(
      (s) => s.deviceType === 'keyboard_mouse' || s.deviceType === 'touch'
    );
    if (existingPrimary) {
      if (existingPrimary.deviceType !== mode) {
        existingPrimary.deviceType = mode;
        existingPrimary.deviceId = mode;
        existingPrimary.deviceName = devName;
        this.emitChange();
      }
      return existingPrimary;
    }
    return this.registerDevice(mode, mode, devName, null, null);
  }

  public rejoinPrimaryInput(mode: 'keyboard_mouse' | 'touch'): void {
    this.manuallyRemovedPrimaryTypes.delete(mode);
    const slot = this.registerPrimaryTouchOrKb(mode, true);
    if (slot) {
      this.emitPing(slot.deviceId);
    }
  }

  public setTouchMoveVector(right: number, forward: number): void {
    if (Math.abs(right) > 0.01 || Math.abs(forward) > 0.01) {
      this.lastTouchTimestamp = performance.now();
      this.activateInputMode('touch');
      this.registerPrimaryTouchOrKb('touch');
    }
    this.touchMoveRight = Math.max(-1, Math.min(1, right));
    this.touchMoveForward = Math.max(-1, Math.min(1, forward));
  }

  public addTouchLookDelta(dx: number, dy: number): void {
    this.lastTouchTimestamp = performance.now();
    this.activateInputMode('touch');
    this.registerPrimaryTouchOrKb('touch');
    this.touchLookDeltaX += dx;
    this.touchLookDeltaY += dy;
  }

  public setTouchButtonState(btn: TouchActionButton, pressed: boolean): void {
    if (pressed) {
      this.lastTouchTimestamp = performance.now();
      this.activateInputMode('touch');
      this.registerPrimaryTouchOrKb('touch');
      if (!this.touchHeld.has(btn)) {
        this.touchJust.add(btn);
      }
      this.touchHeld.add(btn);
    } else {
      this.touchHeld.delete(btn);
    }
  }

  public triggerTouchButtonTap(btn: TouchActionButton): void {
    this.lastTouchTimestamp = performance.now();
    this.activateInputMode('touch');
    this.registerPrimaryTouchOrKb('touch');
    this.touchJust.add(btn);
  }

  public selectTouchSlot(slotIndex: number): void {
    this.lastTouchTimestamp = performance.now();
    this.activateInputMode('touch');
    this.registerPrimaryTouchOrKb('touch');
    this.touchDirectSlot = slotIndex;
  }

  public clearTouchInputs(): void {
    this.touchMoveForward = 0;
    this.touchMoveRight = 0;
    this.touchLookDeltaX = 0;
    this.touchLookDeltaY = 0;
    this.touchHeld.clear();
    this.touchJust.clear();
    this.touchDirectSlot = null;
  }

  public removeSlot(slotIndex: number): void {
    const target = this.slots.find((s) => s.slotIndex === slotIndex);
    if (!target) return;
    if (target.deviceType === 'gamepad' && target.gamepadIndex !== null) {
      this.padRejoinBlockUntilRelease.add(target.gamepadIndex);
    } else if (target.deviceType === 'keyboard_mouse' || target.deviceType === 'touch') {
      this.manuallyRemovedPrimaryTypes.add(target.deviceType);
    }
    this.slots = this.slots.filter((s) => s.slotIndex !== slotIndex);
    this.slots.forEach((s, idx) => {
      s.slotIndex = idx;
    });
    this.pushNotification(`P${slotIndex + 1} (${target.deviceName}) left crew`, 'info');
    this.emitChange();
  }

  public resetAllSlots(): void {
    this.slots = [];
    this.padRejoinBlockUntilRelease.clear();
    this.manuallyRemovedPrimaryTypes.clear();
    this.activeMatchSlotIndices = null;
    this.emitChange();
  }

  private registerDevice(
    deviceId: string,
    deviceType: InputDeviceType,
    deviceName: string,
    gamepadIndex: number | null,
    gamepadSignature: string | null
  ): InternalSlot | null {
    const existing = this.slots.find(
      (s) =>
        s.deviceId === deviceId ||
        (deviceType === 'gamepad' &&
          gamepadSignature &&
          s.gamepadSignature === gamepadSignature &&
          !s.connected)
    );
    if (existing) {
      if (!existing.connected && deviceType === 'gamepad') {
        existing.connected = true;
        existing.deviceId = deviceId;
        existing.gamepadIndex = gamepadIndex;
        this.pushNotification(
          `P${existing.slotIndex + 1} RECONNECTED (${deviceName})`,
          'join'
        );
        this.emitChange();
      }
      return existing;
    }

    if (!this.allowJoining || this.slots.length >= 4) return null;

    const slotIndex = this.slots.length;
    const slot: InternalSlot = {
      slotIndex,
      deviceId,
      deviceType,
      deviceName,
      gamepadIndex,
      gamepadSignature,
      connected: true,
      prevButtons: [],
    };
    this.slots.push(slot);
    this.pushNotification(`P${slotIndex + 1} JOINED (${deviceName})`, 'join');
    this.emitChange();
    this.emitPing(slot.deviceId);
    return slot;
  }

  private onGlobalTouchStart = (e: TouchEvent): void => {
    if (this.disposed) return;
    this.lastTouchTimestamp = performance.now();
    this.activateInputMode('touch');
    const target = e.target as HTMLElement | null;
    const isInteractive = Boolean(
      target?.closest('button, a, input, textarea, select, label, [role="button"]')
    );
    if (!isInteractive || !this.manuallyRemovedPrimaryTypes.has('touch')) {
      this.registerPrimaryTouchOrKb('touch');
    }
    if (this.menuOrPaused && !isInteractive) {
      const touchSlot = this.slots.find((s) => s.deviceType === 'touch');
      if (touchSlot) {
        this.emitPing(touchSlot.deviceId);
      }
    }
  };

  private isTypingInField(): boolean {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || (el as HTMLElement).isContentEditable;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.disposed) return;
    if (this.isTypingInField()) {
      if (e.code === 'Escape' && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      } else {
        return;
      }
    }
    this.activateInputMode('keyboard_mouse');

    const isModifierOrTab = [
      'ShiftLeft',
      'ShiftRight',
      'ControlLeft',
      'ControlRight',
      'AltLeft',
      'AltRight',
      'MetaLeft',
      'MetaRight',
      'Tab',
    ].includes(e.code);
    const isNavKey = [
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Enter',
      'Escape',
      'Backspace',
    ].includes(e.code);

    if (!isModifierOrTab && !e.repeat) {
      // When KB+M was explicitly removed from the roster, nav keys don't silently re-add it.
      if (!this.manuallyRemovedPrimaryTypes.has('keyboard_mouse')) {
        this.registerPrimaryTouchOrKb('keyboard_mouse');
      }
    }

    if (e.code === 'Tab') {
      e.preventDefault();
    }

    if (!this.heldKeys.has(e.code)) {
      this.justPressedKeys.add(e.code);
      const kbSlot = this.slots.find((s) => s.deviceType === 'keyboard_mouse');
      const kbOwnsPuzzle =
        !this.menuOrPaused &&
        this.puzzleDeviceSlotIndex !== null &&
        kbSlot?.slotIndex === this.puzzleDeviceSlotIndex;

      if (this.menuOrPaused) {
        if (e.code === 'ArrowUp') { e.preventDefault(); this.emitMenu('up'); }
        else if (e.code === 'ArrowDown') { e.preventDefault(); this.emitMenu('down'); }
        else if (e.code === 'ArrowLeft') { e.preventDefault(); this.emitMenu('left'); }
        else if (e.code === 'ArrowRight') { e.preventDefault(); this.emitMenu('right'); }
        else if (e.code === 'Enter') { e.preventDefault(); this.emitMenu('confirm'); }
        else if (e.code === 'Escape') { e.preventDefault(); this.emitMenu('pause'); }
        else if (e.code === 'Backspace') { e.preventDefault(); this.emitMenu('back'); }
        else if (!isModifierOrTab && !e.repeat && kbSlot) {
          this.emitPing(kbSlot.deviceId);
        }
      } else if (kbOwnsPuzzle) {
        if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          this.emitMenu('up');
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          this.emitMenu('down');
        } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          e.preventDefault();
          this.emitMenu('left');
        } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          e.preventDefault();
          this.emitMenu('right');
        } else if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          this.emitMenu('confirm');
        } else if (e.code === 'Escape' || e.code === 'Backspace') {
          e.preventDefault();
          this.emitMenu('back');
        }
      } else if (e.code === 'Escape') {
        this.emitMenu('pause');
      }
    }
    this.heldKeys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private onBlur = (): void => {
    this.heldKeys.clear();
    this.justPressedKeys.clear();
    this.mouseLeftHeld = false;
    this.mouseLeftJust = false;
    this.mouseRightHeld = false;
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    this.clearTouchInputs();
  };

  private onMouseDown = (e: MouseEvent): void => {
    // Ignore browser-synthesized mouse events shortly after real touch input
    if (performance.now() - this.lastTouchTimestamp < 600) return;

    this.activateInputMode('keyboard_mouse');
    const target = e.target as HTMLElement | null;
    const isInteractive = Boolean(
      target?.closest('button, a, input, textarea, select, label, [role="button"]')
    );

    if (!this.manuallyRemovedPrimaryTypes.has('keyboard_mouse')) {
      this.registerPrimaryTouchOrKb('keyboard_mouse');
    }

    if (this.menuOrPaused && (e.button !== 0 || !isInteractive)) {
      const kbSlot = this.slots.find((s) => s.deviceType === 'keyboard_mouse');
      if (kbSlot) {
        this.emitPing(kbSlot.deviceId);
      }
    }

    if (e.button === 0) {
      if (!this.mouseLeftHeld) this.mouseLeftJust = true;
      this.mouseLeftHeld = true;
    } else if (e.button === 2) {
      this.mouseRightHeld = true;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseLeftHeld = false;
    else if (e.button === 2) this.mouseRightHeld = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    this.mouseDeltaX += e.movementX;
    this.mouseDeltaY += e.movementY;
  };

  private onWheel = (e: WheelEvent): void => {
    if (Math.abs(e.deltaY) >= 4) {
      this.mouseWheelDir = e.deltaY > 0 ? 1 : -1;
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.pointerLocked) e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = Boolean(this.canvasEl && document.pointerLockElement === this.canvasEl);
    this.emitChange();
  };

  private formatPadName(pad: Gamepad): string {
    const raw = pad.id || `Controller ${pad.index + 1}`;
    const short = raw.replace(/\(.*?\)/g, '').trim();
    return short.length > 22 ? `${short.slice(0, 20)}..` : short || `Controller ${pad.index + 1}`;
  }

  private onGamepadConnected = (e: GamepadEvent): void => {
    const pad = e.gamepad;
    const sig = `${pad.id}#${pad.index}`;
    const existingDisconnected = this.slots.find(
      (s) =>
        s.deviceType === 'gamepad' &&
        !s.connected &&
        (s.gamepadSignature === sig || s.gamepadIndex === pad.index)
    );
    if (existingDisconnected) {
      existingDisconnected.connected = true;
      existingDisconnected.gamepadIndex = pad.index;
      existingDisconnected.deviceId = `gp:${pad.index}:${pad.id}`;
      this.pushNotification(
        `P${existingDisconnected.slotIndex + 1} CONTROLLER RECONNECTED`,
        'join'
      );
      this.emitChange();
    } else {
      this.pushNotification(`${this.formatPadName(pad)} DETECTED — PRESS ANY BUTTON TO JOIN`, 'info');
    }
  };

  private onGamepadDisconnected = (e: GamepadEvent): void => {
    const pad = e.gamepad;
    const slot = this.slots.find(
      (s) => s.deviceType === 'gamepad' && s.gamepadIndex === pad.index
    );
    if (slot) {
      slot.connected = false;
      this.pushNotification(
        `P${slot.slotIndex + 1} CONTROLLER DISCONNECTED — RECONNECT TO RESUME`,
        'warn'
      );
      this.emitChange();
    }
  };

  public pollGlobalDevices(
    dt: number,
    inMenuOrPaused: boolean,
    puzzleDeviceSlotIndex: number | null = null
  ): void {
    this.menuOrPaused = inMenuOrPaused;
    this.puzzleDeviceSlotIndex = puzzleDeviceSlotIndex;
    const puzzleSlot =
      puzzleDeviceSlotIndex !== null
        ? this.slots.find((s) => s.slotIndex === puzzleDeviceSlotIndex)
        : undefined;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];

    for (const s of this.slots) {
      if (s.deviceType === 'gamepad' && s.gamepadIndex !== null) {
        const gp = pads[s.gamepadIndex];
        if ((!gp || !gp.connected) && s.connected) {
          s.connected = false;
          this.pushNotification(`P${s.slotIndex + 1} CONTROLLER DISCONNECTED`, 'warn');
          this.emitChange();
        } else if (gp && gp.connected && !s.connected) {
          s.connected = true;
          this.pushNotification(`P${s.slotIndex + 1} CONTROLLER RECONNECTED`, 'join');
          this.emitChange();
        }
      }
    }

    for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (!pad || !pad.connected) continue;

      const devId = `gp:${pad.index}:${pad.id}`;
      const sig = `${pad.id}#${pad.index}`;
      const anyButtonPressed = pad.buttons.some((b) => b.pressed || b.value > 0.5);
      const anyStickMoved = pad.axes.some((a) => Number.isFinite(a) && Math.abs(a) > 0.45 && Math.abs(a) <= 1.05);

      if (anyButtonPressed || anyStickMoved) {
        // Hide mobile touch controls whenever a physical controller is actively used
        if (this.activeInputMode === 'touch') {
          this.activateInputMode('gamepad');
        }
      }

      if (!anyButtonPressed && this.padRejoinBlockUntilRelease.has(pad.index)) {
        this.padRejoinBlockUntilRelease.delete(pad.index);
      }

      let slotForPad = this.slots.find((s) => s.gamepadIndex === pad.index && s.connected);

      if (anyButtonPressed && !this.padRejoinBlockUntilRelease.has(pad.index)) {
        if (!slotForPad && this.allowJoining) {
          this.registerDevice(devId, 'gamepad', this.formatPadName(pad), pad.index, sig);
          slotForPad = this.slots.find((s) => s.gamepadIndex === pad.index && s.connected);
        }
      }

      const prev = this.prevMenuPadState.get(pad.index) ?? {
        up: false,
        down: false,
        left: false,
        right: false,
        a: false,
        b: false,
        start: false,
        repeatTimer: 0,
        prevPingBtns: [],
        lastStickPingAt: 0,
      };

      const dz = 0.55;
      const rawAxX = pad.axes[0];
      const rawAxY = pad.axes[1];
      const axX = Number.isFinite(rawAxX) ? rawAxX : 0;
      const axY = Number.isFinite(rawAxY) ? rawAxY : 0;

      // Support optional POV hat (axis 9) on non-standard controllers
      const hat = pad.axes[9];
      const hasHat = pad.mapping !== 'standard' && Number.isFinite(hat) && Math.abs(hat) <= 1.05;
      const hatUp = hasHat && (hat < -0.75 || hat > 0.75);
      const hatRight = hasHat && hat > -0.75 && hat < -0.15;
      const hatDown = hasHat && hat > -0.15 && hat < 0.45;
      const hatLeft = hasHat && hat > 0.45 && hat < 0.95;

      const curUp = Boolean(pad.buttons[12]?.pressed || axY < -dz || hatUp);
      const curDown = Boolean(pad.buttons[13]?.pressed || axY > dz || hatDown);
      const curLeft = Boolean(pad.buttons[14]?.pressed || axX < -dz || hatLeft);
      const curRight = Boolean(pad.buttons[15]?.pressed || axX > dz || hatRight);
      const curA = Boolean(pad.buttons[0]?.pressed);
      const curB = Boolean(pad.buttons[1]?.pressed);
      const curStart = Boolean(pad.buttons[9]?.pressed);

      const padOwnsPuzzle = Boolean(
        puzzleSlot && puzzleSlot.deviceType === 'gamepad' && puzzleSlot.gamepadIndex === pad.index
      );
      const padIsActiveInMatch = Boolean(
        slotForPad &&
          (!this.activeMatchSlotIndices ||
            this.activeMatchSlotIndices.includes(slotForPad.slotIndex))
      );

      // Only devices in the Dynamic Input Roster can control menus/selection/pause
      // (When allowJoining is false, non-roster controllers are strictly ignored.)
      const canPadUseMenu = Boolean(slotForPad) || this.allowJoining;
      const allowPadMenuNav =
        (inMenuOrPaused && canPadUseMenu) || padOwnsPuzzle;

      const canPadPause = inMenuOrPaused ? canPadUseMenu : padIsActiveInMatch;
      if (canPadPause && curStart && !prev.start) {
        this.emitMenu('pause');
      }

      if (allowPadMenuNav) {
        if (curUp || curDown || curLeft || curRight) {
          if (!prev.up && curUp) {
            this.emitMenu('up');
            prev.repeatTimer = 0.28;
          } else if (!prev.down && curDown) {
            this.emitMenu('down');
            prev.repeatTimer = 0.28;
          } else if (!prev.left && curLeft) {
            this.emitMenu('left');
            prev.repeatTimer = 0.28;
          } else if (!prev.right && curRight) {
            this.emitMenu('right');
            prev.repeatTimer = 0.28;
          } else {
            prev.repeatTimer -= dt;
            if (prev.repeatTimer <= 0) {
              if (curUp) this.emitMenu('up');
              else if (curDown) this.emitMenu('down');
              else if (curLeft) this.emitMenu('left');
              else if (curRight) this.emitMenu('right');
              prev.repeatTimer = 0.14;
            }
          }
        } else {
          prev.repeatTimer = 0;
        }

        if (curA && !prev.a) this.emitMenu('confirm');
        if (curB && !prev.b) this.emitMenu('back');
      }

      // Highlight roster device whenever an unused/idle button or right-stick moves in menus/selection
      const curPingBtns = pad.buttons.map((b, idx) => {
        if ([0, 1, 9, 12, 13, 14, 15].includes(idx)) return false;
        return Boolean(b.pressed || b.value > 0.5);
      });
      if (inMenuOrPaused && slotForPad) {
        const unusedBtnJustPressed = curPingBtns.some(
          (pressed, idx) => pressed && !prev.prevPingBtns[idx]
        );
        const rsMag = Math.hypot(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
        const nowMs = performance.now();
        const stickPing = Number.isFinite(rsMag) && rsMag > 0.55 && nowMs - prev.lastStickPingAt > 350;
        if (unusedBtnJustPressed || stickPing) {
          if (stickPing) prev.lastStickPingAt = nowMs;
          this.emitPing(slotForPad.deviceId);
        }
      }

      prev.up = curUp;
      prev.down = curDown;
      prev.left = curLeft;
      prev.right = curRight;
      prev.a = curA;
      prev.b = curB;
      prev.start = curStart;
      prev.prevPingBtns = curPingBtns;
      this.prevMenuPadState.set(pad.index, prev);
    }
  }

  public samplePlayerInput(slotIndex: number, dt: number): PlayerInputFrame {
    const empty: PlayerInputFrame = {
      moveForward: 0,
      moveRight: 0,
      lookYawDelta: 0,
      lookPitchDelta: 0,
      fireHeld: false,
      fireJust: false,
      aimHeld: false,
      interactJust: false,
      reloadJust: false,
      flashlightJust: false,
      jumpJust: false,
      cycleWeaponJust: false,
      directSlotIndex: null,
      swapSlotJust: false,
      swapTargetSlot: null,
      cycleSlotJust: 0,
      useItemJust: false,
      dropItemJust: false,
    };

    if (this.activeMatchSlotIndices && !this.activeMatchSlotIndices.includes(slotIndex)) {
      return empty;
    }

    const slot = this.slots.find((s) => s.slotIndex === slotIndex);
    if (!slot || !slot.connected) return empty;

    if (slot.deviceType === 'touch') {
      const ySign = this.settings.invertY ? 1 : -1;
      const touchSens = 0.0052 * this.settings.touchSensitivity;
      return {
        moveForward: this.touchMoveForward,
        moveRight: this.touchMoveRight,
        lookYawDelta: -this.touchLookDeltaX * touchSens,
        lookPitchDelta: this.touchLookDeltaY * touchSens * ySign,
        fireHeld: this.touchHeld.has('fire'),
        fireJust: this.touchJust.has('fire'),
        aimHeld: this.touchHeld.has('aim'),
        interactJust: this.touchJust.has('interact'),
        reloadJust: this.touchJust.has('reload'),
        flashlightJust: this.touchJust.has('flashlight'),
        jumpJust: this.touchJust.has('jump'),
        cycleWeaponJust: this.touchJust.has('cycleWeapon'),
        directSlotIndex: this.touchDirectSlot,
        swapSlotJust: this.touchJust.has('swapSlot'),
        swapTargetSlot: null,
        cycleSlotJust: 0,
        useItemJust: false,
        dropItemJust: this.touchJust.has('dropItem'),
      };
    }

    if (slot.deviceType === 'keyboard_mouse') {
      const kb = this.settings.keybinds;
      let moveF = 0;
      let moveR = 0;
      if (this.heldKeys.has(kb.forward)) moveF += 1;
      if (this.heldKeys.has(kb.backward)) moveF -= 1;
      if (this.heldKeys.has(kb.right)) moveR += 1;
      if (this.heldKeys.has(kb.left)) moveR -= 1;

      const sens = 0.0022 * this.settings.mouseSensitivity;
      const ySign = this.settings.invertY ? 1 : -1;
      let lookYaw = -this.mouseDeltaX * sens;
      let lookPitch = this.mouseDeltaY * sens * ySign;

      if (!this.pointerLocked) {
        const fallbackSpeed = 2.2;
        if (this.heldKeys.has('ArrowLeft')) lookYaw += fallbackSpeed * dt;
        if (this.heldKeys.has('ArrowRight')) lookYaw -= fallbackSpeed * dt;
        if (this.heldKeys.has('ArrowUp')) lookPitch += 1.4 * dt;
        if (this.heldKeys.has('ArrowDown')) lookPitch -= 1.4 * dt;
      }

      const shiftHeld =
        this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');
      let pressedDigit: number | null = null;
      if (this.justPressedKeys.has('Digit1')) pressedDigit = 0;
      else if (this.justPressedKeys.has('Digit2')) pressedDigit = 1;
      else if (this.justPressedKeys.has('Digit3')) pressedDigit = 2;

      const directSlotIndex = !shiftHeld ? pressedDigit : null;
      const swapTargetSlot = shiftHeld ? pressedDigit : null;
      const cycleSlotJust =
        (this.justPressedKeys.has(kb.cycleSlot) ? 1 : 0) + this.mouseWheelDir;

      return {
        moveForward: moveF,
        moveRight: moveR,
        lookYawDelta: lookYaw,
        lookPitchDelta: lookPitch,
        fireHeld: this.mouseLeftHeld,
        fireJust: this.mouseLeftJust,
        aimHeld: this.mouseRightHeld,
        interactJust: this.justPressedKeys.has(kb.interact),
        reloadJust: this.justPressedKeys.has(kb.reload),
        flashlightJust: this.justPressedKeys.has(kb.flashlight),
        jumpJust: this.justPressedKeys.has(kb.jump),
        cycleWeaponJust: this.justPressedKeys.has(kb.cycleWeapon),
        directSlotIndex,
        swapSlotJust: this.justPressedKeys.has(kb.swapSlot),
        swapTargetSlot,
        cycleSlotJust,
        useItemJust: this.justPressedKeys.has(kb.useItem),
        dropItemJust: this.justPressedKeys.has(kb.dropItem),
      };
    }

    // Gamepad device
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = slot.gamepadIndex !== null ? pads[slot.gamepadIndex] : null;
    if (!pad || !pad.connected) return empty;

    const dz = this.settings.controllerDeadzone;
    const applyDz = (v: number) => {
      if (!Number.isFinite(v) || Math.abs(v) < dz) return 0;
      const sign = Math.sign(v);
      return (sign * (Math.abs(v) - dz)) / (1 - dz);
    };

    const prev = slot.prevButtons;
    const isPressed = (idx: number) =>
      Boolean(pad.buttons[idx]?.pressed || (pad.buttons[idx]?.value ?? 0) > 0.45);
    const just = (idx: number) => isPressed(idx) && !prev[idx];

    const moveRight = applyDz(pad.axes[0] ?? 0) || 0;
    const moveForward = -applyDz(pad.axes[1] ?? 0) || 0;

    const rsX = applyDz(pad.axes[2] ?? 0);
    const rsY = applyDz(pad.axes[3] ?? 0);
    const lookSpeed = 2.6 * this.settings.controllerSensitivity;
    const ySign = this.settings.invertY ? 1 : -1;

    const frame: PlayerInputFrame = {
      moveForward,
      moveRight,
      lookYawDelta: -rsX * lookSpeed * dt || 0,
      lookPitchDelta: rsY * lookSpeed * 0.78 * ySign * dt || 0,
      fireHeld: isPressed(7),
      fireJust: just(7),
      aimHeld: isPressed(6),
      interactJust: just(0), // A / Cross
      jumpJust: just(1), // B / Circle
      reloadJust: just(2), // X / Square
      cycleWeaponJust: just(3), // Y / Triangle
      directSlotIndex: null,
      swapSlotJust: just(8), // Back / Select
      swapTargetSlot: null,
      cycleSlotJust: (just(5) || just(15) ? 1 : 0) - (just(4) || just(14) ? 1 : 0),
      useItemJust: just(12), // D-Pad Up
      flashlightJust: just(13), // D-Pad Down
      dropItemJust: just(11), // R3 stick press
    };

    slot.prevButtons = pad.buttons.map((_, idx) => isPressed(idx));
    return frame;
  }

  public endFrame(): void {
    this.justPressedKeys.clear();
    this.mouseLeftJust = false;
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    this.mouseWheelDir = 0;
    this.touchLookDeltaX = 0;
    this.touchLookDeltaY = 0;
    this.touchJust.clear();
    this.touchDirectSlot = null;
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('touchstart', this.onGlobalTouchStart);
    window.removeEventListener('gamepadconnected', this.onGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    if (this.canvasEl) {
      this.canvasEl.removeEventListener('contextmenu', this.onContextMenu);
    }
  }
}
