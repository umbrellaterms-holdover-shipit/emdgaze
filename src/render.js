import {draw} from './gaze.js';

// Keep tracking physics in configured coordinates. Only the display adapts to
// the viewport, so changing orientation does not change calibration or speed.
export function fitScene(state, cfg, width, height) {
  const sx = width / cfg.screen.width, sy = height / cfg.screen.height;
  const size = Math.max(.65, Math.min(sx, sy));
  return {
    state: {...state, top: state.top * sx, bottom: state.bottom * sx,
      bubbles: state.bubbles.map(b => ({radius: b.radius * size, max: b.max * size}))},
    cfg: {...cfg, screen: {width, height},
      dot: {...cfg.dot, radius: cfg.dot.radius * size},
      text: {...cfg.text, font_size: cfg.text.font_size * size, y_offset: cfg.text.y_offset * sy},
      typing: {...cfg.typing, font_size: cfg.typing.font_size * size},
      link_distance_threshold: cfg.link_distance_threshold * Math.max(sx, sy)}
  };
}

export function paintScene(canvas, state, cfg, fill = false, typing = null) {
  if (!canvas) return;
  const width = fill ? Math.max(1, canvas.clientWidth) : cfg.screen.width;
  const height = fill ? Math.max(1, canvas.clientHeight) : cfg.screen.height;
  const ratio = fill ? Math.min(globalThis.devicePixelRatio || 1, 2) : 1;
  const pixelsWide = Math.round(width * ratio), pixelsHigh = Math.round(height * ratio);
  if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
  if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const fitted = fill ? fitScene(state, cfg, width, height) : {state, cfg};
  draw(ctx, fitted.state, fitted.cfg, typing);
}
