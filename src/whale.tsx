import { useEffect, useRef, useState } from "react";
import idle from "./mascot/idle.webm";
import thinking from "./mascot/thinking.webm";
import working from "./mascot/working.webm";
import alert from "./mascot/alert.webm";
import happy from "./mascot/happy.webm";
import happyPose from "./mascot/happy-pose.png";
import sadPose from "./mascot/alert-pose.png";
import puzzledPose from "./mascot/thinking-pose.png";

export type MascotAnimation =
  | "idle"
  | "thinking"
  | "working"
  | "alert"
  | "happy";
export type MascotExpression = "happy" | "sad" | "puzzled" | "unknown";
const clips: Record<MascotAnimation, string> = {
  idle,
  thinking,
  working,
  alert,
  happy,
};
const poses: Partial<Record<MascotAnimation, string>> = {
  happy: happyPose,
  alert: sadPose,
  thinking: puzzledPose,
};
/** Original dsh-pet VP9-alpha clips; canvas keeps transparent video frames visible. */
export function Whale({
  mood = "green",
  running = false,
  active = true,
  animation,
  motion,
  expression,
}: {
  mood?: string;
  running?: boolean;
  active?: boolean;
  animation?: MascotAnimation;
  motion?: boolean;
  expression?: MascotExpression;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const selected =
    animation ??
    (expression
      ? expression === "happy"
        ? "happy"
        : expression === "sad"
          ? "alert"
          : expression === "puzzled"
            ? "thinking"
            : "idle"
      : mood === "red"
        ? "alert"
        : mood === "amber"
          ? "thinking"
          : running
            ? "working"
            : "idle");
  useEffect(() => {
    const element = video.current,
      surface = canvas.current,
      context = surface?.getContext("2d");
    if (!element || !surface || !context) return;
    // Exact frames extracted from the original clips keep paused ring expressions
    // reliable: a paused VP9 seek can paint the previously decoded frame.
    const poseUrl =
      expression && motion === false ? poses[selected] : undefined;
    if (poseUrl) {
      let stopped = false;
      const pose = new Image();
      setFailed(false);
      pose.onload = () => {
        if (stopped) return;
        context.clearRect(0, 0, surface.width, surface.height);
        context.drawImage(
          pose,
          180,
          0,
          280,
          340,
          0,
          0,
          surface.width,
          surface.height,
        );
        surface.dataset.animation = selected;
        surface.dataset.ready = "true";
        surface.dataset.frames = "1";
        surface.dataset.pose = selected;
      };
      pose.onerror = () => {
        if (!stopped) setFailed(true);
      };
      pose.src = poseUrl;
      return () => {
        stopped = true;
        pose.onload = null;
        pose.onerror = null;
      };
    }
    delete surface.dataset.pose;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let stopped = false,
      callback: number | null = null,
      frames = 0,
      lastPaint = 0;
    const cancelFrame = () => {
      if (callback === null) return;
      cancelAnimationFrame(callback);
      callback = null;
    };
    const draw = () => {
      if (stopped || element.readyState < 2) return;
      context.clearRect(0, 0, surface.width, surface.height);
      // The upstream files are 640×360 with transparent margins. Crop the canvas,
      // retaining the original pixels, aspect ratio, face, hair, costume and tail.
      context.drawImage(
        element,
        180,
        0,
        280,
        340,
        0,
        0,
        surface.width,
        surface.height,
      );
      surface.dataset.animation = selected;
      surface.dataset.ready = "true";
      surface.dataset.frames = String(++frames);
    };
    const tick = (time = 0) => {
      callback = null;
      if (time - lastPaint >= 40) {
        draw();
        lastPaint = time;
      }
      if (
        !stopped &&
        !element.paused &&
        (motion ?? !reduce.matches) &&
        !document.hidden
      ) {
        callback = requestAnimationFrame(tick);
      }
    };
    const updatePlayback = () => {
      if (stopped) return;
      cancelFrame();
      if (!active || !(motion ?? !reduce.matches) || document.hidden) {
        element.pause();
        draw();
        return;
      }
      void element
        .play()
        .then(() => {
          if (!stopped) tick();
        })
        .catch(() => draw());
    };
    setFailed(false);
    element.muted = true;
    element.playsInline = true;
    element.loop = true;
    element.onloadeddata = () => {
      // VP9-alpha can decode an empty opening frame. Seek to an existing,
      // visible pose before honoring reduced motion or an offline pause.
      const stillTime =
        selected === "happy"
          ? 6
          : selected === "idle"
            ? 1.2
            : selected === "alert"
              ? 3.7
              : 5;
      element.currentTime = Math.min(stillTime, element.duration / 2);
    };
    element.onseeked = () => {
      draw();
      updatePlayback();
    };
    element.onerror = () => {
      if (!stopped) setFailed(true);
    };
    element.src = clips[selected];
    element.load();
    reduce.addEventListener("change", updatePlayback);
    document.addEventListener("visibilitychange", updatePlayback);
    return () => {
      stopped = true;
      cancelFrame();
      element.pause();
      element.onloadeddata = null;
      element.onseeked = null;
      element.onerror = null;
      reduce.removeEventListener("change", updatePlayback);
      document.removeEventListener("visibilitychange", updatePlayback);
      element.removeAttribute("src");
      element.load();
    };
  }, [selected, active, motion, expression]);
  return (
    <span
      className="rs-whale rs-original-whale"
      data-animation={selected}
      data-expression={expression}
    >
      <video
        ref={video}
        muted
        playsInline
        aria-hidden="true"
        className="rs-mascot-video"
      />
      <canvas
        ref={canvas}
        width={560}
        height={680}
        aria-hidden="true"
        className="rs-mascot-canvas"
      />
      {failed && <span className="rs-mascot-load-error">角色动画暂未加载</span>}
    </span>
  );
}
