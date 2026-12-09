"use strict";

function localToday() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

let today = localToday();
let selectedStart = dayDate(Math.max(dayNumber(today < sampleStart ? today : sampleStart), dayNumber(today) - 29));
let selectedDate = today;
let viewStart = dayNumber(today < sampleStart ? today : sampleStart);
let viewEnd = dayNumber(ForecastModel.monthDate(today, 3)) + 1;
let timelineDrag = null;

const startInput = document.getElementById("timeline-start");
const endInput = document.getElementById("timeline-end");
const scale = document.getElementById("timeline-scale");
const rangeWindow = document.getElementById("timeline-window");
const startHandle = document.getElementById("timeline-start-handle");
const endHandle = document.getElementById("timeline-end-handle");
const zoomInButton = document.getElementById("timeline-zoom-in");
const zoomOutButton = document.getElementById("timeline-zoom-out");
const panLeftButton = document.getElementById("timeline-pan-left");
const panRightButton = document.getElementById("timeline-pan-right");
const tickFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });

function firstTimelineDay() {
  return dayNumber(today < sampleStart ? today : sampleStart);
}
function lastTimelineBoundary() { return dayNumber(ForecastModel.monthDate(today, 240)) + 1; }
function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
function isTodayView() { return selectedDate === today; }

function setViewport(start, span) {
  const min = firstTimelineDay();
  const max = lastTimelineBoundary();
  const width = clamp(span, 1, max - min);
  viewStart = clamp(Math.round(start), min, max - width);
  viewEnd = viewStart + width;
}

function revealDay(day) {
  const span = viewEnd - viewStart;
  if (day < viewStart) setViewport(day, span);
  else if (day >= viewEnd) setViewport(day - span + 1, span);
}

function renderTimelineRuler() {
  const min = firstTimelineDay();
  const max = lastTimelineBoundary();
  const start = dayNumber(selectedStart);
  const end = dayNumber(selectedDate) + 1;
  const span = viewEnd - viewStart;
  const position = (day) => (day - viewStart) / span * 100;
  const futureZone = document.getElementById("timeline-future-zone");
  const futureStart = clamp(position(dayNumber(today) + 1), 0, 100);
  futureZone.style.left = `${futureStart}%`;
  futureZone.hidden = futureStart >= 100;
  const visibleStart = Math.max(start, viewStart);
  const visibleEnd = Math.min(end, viewEnd);
  rangeWindow.hidden = visibleStart >= visibleEnd;
  rangeWindow.style.left = `${position(visibleStart)}%`;
  rangeWindow.style.width = `${Math.max(0, position(visibleEnd) - position(visibleStart))}%`;
  rangeWindow.classList.toggle("continues-left", start < viewStart);
  rangeWindow.classList.toggle("continues-right", end > viewEnd);
  rangeWindow.setAttribute("aria-label", `Move selected range, ${formatDate(selectedStart)} to ${formatDate(selectedDate)}. Use left and right arrow keys.`);

  startHandle.hidden = start < viewStart || start >= viewEnd;
  endHandle.hidden = end <= viewStart || end > viewEnd;
  startHandle.style.left = `${position(start)}%`;
  endHandle.style.left = `${position(end)}%`;
  for (const [handle, value, lower, upper] of [
    [startHandle, start, min, end - 1],
    [endHandle, end - 1, start, max - 1]
  ]) {
    handle.setAttribute("aria-valuemin", String(lower));
    handle.setAttribute("aria-valuemax", String(upper));
    handle.setAttribute("aria-valuenow", String(value));
    handle.setAttribute("aria-valuetext", formatDate(dayDate(value)));
  }

  const ticks = document.getElementById("timeline-ticks");
  const grid = document.getElementById("timeline-grid");
  ticks.replaceChildren();
  grid.replaceChildren();
  const count = Math.min(5, span);
  for (let index = 0; index < count; index += 1) {
    const day = viewStart + Math.round((span - 1) * index / (count - 1 || 1));
    const x = position(day + 0.5);
    const tick = document.createElement("span");
    tick.style.left = `${x}%`;
    tick.textContent = tickFormat.format(new Date(`${dayDate(day)}T00:00:00Z`));
    ticks.append(tick);
    const line = document.createElement("span");
    line.style.left = `${x}%`;
    grid.append(line);
  }

  panLeftButton.disabled = viewStart === min;
  panRightButton.disabled = viewEnd === max;
  zoomInButton.disabled = span === 1;
  zoomOutButton.disabled = span === max - min;
  const outside = start < viewStart || end > viewEnd;
  setText("timeline-scale-status", `Calendar: ${formatDate(dayDate(viewStart))} to ${formatDate(dayDate(viewEnd - 1))}.${outside ? " Part of the selected range is outside the visible calendar; pan or zoom out to see it." : ""}`);
}

function renderTimelineSelection() {
  startInput.min = dayDate(firstTimelineDay());
  startInput.max = selectedDate;
  endInput.min = selectedStart;
  endInput.max = dayDate(lastTimelineBoundary() - 1);
  startInput.value = selectedStart;
  endInput.value = selectedDate;
  setText("timeline-label", `${formatDate(selectedStart)} to ${formatDate(selectedDate)} (inclusive)`);
  setText("overview-date", formatDate(selectedDate));
  setText("timeline-note", selectedDate > today
    ? "Future view: purple values are hypothetical, based on whole monthly steps through the range end. Record edits are disabled; alerts reflect today."
    : isTodayView()
      ? "Balances are at the range end; activity and period totals cover the inclusive range. Adjust fictional assumptions on each breakdown to explore future scenarios."
      : "Historical view is read-only. Balances are at the range end; activity and period totals cover the inclusive range. Alerts reflect today.");
  renderTimelineRuler();
}

function setTimelineRange(start, end, reveal) {
  if (start === dayNumber(selectedStart) && end === dayNumber(selectedDate) && reveal === undefined) return;
  selectedStart = dayDate(start);
  selectedDate = dayDate(end);
  if (reveal !== undefined) revealDay(reveal);
  renderTimelineSelection();
  refreshTimelineView(false);
}

function moveSelection(delta) {
  const start = dayNumber(selectedStart);
  const end = dayNumber(selectedDate);
  const shift = clamp(delta, firstTimelineDay() - start, lastTimelineBoundary() - 1 - end);
  if (shift) setTimelineRange(start + shift, end + shift, shift < 0 ? start + shift : end + shift);
}

function changeEndpoint(which, value) {
  const start = dayNumber(selectedStart);
  const end = dayNumber(selectedDate);
  if (which === "start") {
    const next = clamp(value, firstTimelineDay(), end);
    if (next !== start) setTimelineRange(next, end, next);
  } else {
    const next = clamp(value, start, lastTimelineBoundary() - 1);
    if (next !== end) setTimelineRange(start, next, next);
  }
}

function zoomTimeline(inward) {
  const span = viewEnd - viewStart;
  const maxSpan = lastTimelineBoundary() - firstTimelineDay();
  const next = inward ? Math.max(1, Math.ceil(span / 2)) : Math.min(maxSpan, span * 2);
  const selectionCenter = (dayNumber(selectedStart) + dayNumber(selectedDate) + 1) / 2;
  const center = inward && selectionCenter >= viewStart && selectionCenter <= viewEnd
    ? selectionCenter : (viewStart + viewEnd) / 2;
  setViewport(center - next / 2, next);
  renderTimelineRuler();
}

function panTimeline(direction) {
  const span = viewEnd - viewStart;
  setViewport(viewStart + direction * Math.max(1, Math.floor(span / 2)), span);
  renderTimelineRuler();
}

function initializeTimeline() {
  renderTimelineSelection();
}

for (const [input, which] of [[startInput, "start"], [endInput, "end"]]) {
  input.addEventListener("change", () => {
    if (!input.checkValidity()) {
      input.value = which === "start" ? selectedStart : selectedDate;
      setText("timeline-note", "Choose valid dates in order, within the timeline's historical and 20-year future bounds.");
      return;
    }
    changeEndpoint(which, dayNumber(input.value));
  });
}
document.getElementById("timeline-today").addEventListener("click", () => {
  const length = dayNumber(selectedDate) - dayNumber(selectedStart);
  const end = dayNumber(today);
  setTimelineRange(Math.max(firstTimelineDay(), end - length), end, end);
});
zoomInButton.addEventListener("click", () => zoomTimeline(true));
zoomOutButton.addEventListener("click", () => zoomTimeline(false));
panLeftButton.addEventListener("click", () => panTimeline(-1));
panRightButton.addEventListener("click", () => panTimeline(1));

scale.addEventListener("wheel", (event) => {
  if (document.activeElement !== scale || event.deltaY === 0) return;
  event.preventDefault();
  zoomTimeline(event.deltaY < 0);
}, { passive: false });

scale.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  const target = event.target.closest(".timeline-handle, .timeline-window");
  const part = target === startHandle ? "start" : target === endHandle ? "end" : target === rangeWindow ? "move" : "pan";
  if (part === "pan") scale.focus({ preventScroll: true });
  else target.focus({ preventScroll: true });
  timelineDrag = {
    pointerId: event.pointerId, part, x: event.clientX,
    start: dayNumber(selectedStart), end: dayNumber(selectedDate),
    viewStart, span: viewEnd - viewStart, width: scale.getBoundingClientRect().width
  };
  scale.setPointerCapture(event.pointerId);
  event.preventDefault();
});
scale.addEventListener("pointermove", (event) => {
  if (!timelineDrag || timelineDrag.pointerId !== event.pointerId || !timelineDrag.width) return;
  const drag = timelineDrag;
  const delta = Math.round((event.clientX - drag.x) / drag.width * drag.span);
  if (drag.part === "pan") {
    setViewport(drag.viewStart - delta, drag.span);
    renderTimelineRuler();
  } else if (drag.part === "move") {
    const shift = clamp(delta, firstTimelineDay() - drag.start, lastTimelineBoundary() - 1 - drag.end);
    setTimelineRange(drag.start + shift, drag.end + shift);
  } else if (drag.part === "start") {
    setTimelineRange(clamp(drag.start + delta, firstTimelineDay(), drag.end), drag.end);
  } else {
    setTimelineRange(drag.start, clamp(drag.end + delta, drag.start, lastTimelineBoundary() - 1));
  }
});
function endDrag(event) {
  if (timelineDrag && timelineDrag.pointerId === event.pointerId) timelineDrag = null;
}
scale.addEventListener("pointerup", endDrag);
scale.addEventListener("pointercancel", endDrag);
scale.addEventListener("lostpointercapture", endDrag);

for (const [handle, which] of [[startHandle, "start"], [endHandle, "end"]]) {
  handle.addEventListener("keydown", (event) => {
    const value = dayNumber(which === "start" ? selectedStart : selectedDate);
    const delta = event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1
      : event.key === "ArrowRight" || event.key === "ArrowUp" ? 1
      : event.key === "PageDown" ? -7 : event.key === "PageUp" ? 7 : 0;
    if (delta) changeEndpoint(which, value + delta);
    else if (event.key === "Home") changeEndpoint(which, firstTimelineDay());
    else if (event.key === "End") changeEndpoint(which, lastTimelineBoundary() - 1);
    else return;
    event.preventDefault();
  });
}
rangeWindow.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  moveSelection(event.key === "ArrowLeft" ? -1 : 1);
});
scale.addEventListener("keydown", (event) => {
  if (event.target !== scale) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") panTimeline(event.key === "ArrowLeft" ? -1 : 1);
  else if (event.key === "+" || event.key === "=") zoomTimeline(true);
  else if (event.key === "-") zoomTimeline(false);
  else return;
  event.preventDefault();
});

function refreshToday() {
  const current = localToday();
  if (current === today) return;
  const wasToday = isTodayView();
  const length = dayNumber(selectedDate) - dayNumber(selectedStart);
  today = current;
  const end = clamp(wasToday ? dayNumber(today) : dayNumber(selectedDate), firstTimelineDay(), lastTimelineBoundary() - 1);
  const start = clamp(wasToday ? end - length : dayNumber(selectedStart), firstTimelineDay(), end);
  setViewport(viewStart, viewEnd - viewStart);
  setTimelineRange(start, end, wasToday ? end : undefined);
  renderTimelineSelection();
  refreshTimelineView(true);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshToday(); });
setInterval(refreshToday, 60000);
