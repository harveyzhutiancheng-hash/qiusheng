(() => {
  'use strict';

  // A binary heap keeps the frontier small even on long trips across the valley.
  function push(heap, node) {
    let i = heap.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].rank <= node.rank) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = node;
  }

  function pop(heap) {
    const first = heap[0];
    const last = heap.pop();
    if (!heap.length) return first;
    let i = 0;
    while (i * 2 + 1 < heap.length) {
      let child = i * 2 + 1;
      if (child + 1 < heap.length && heap[child + 1].rank < heap[child].rank) child++;
      if (heap[child].rank >= last.rank) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = last;
    return first;
  }

  Fog.findPath = function findPath(start, goal, blocked, radius = 4) {
    if (!Number.isFinite(radius) || radius < 0) return null;
    const solid = (x, y) => Math.abs(x) > 6848 || Math.abs(y) > 7104 || blocked(x, y);
    const distance = p => Math.hypot(goal.x - p.x, goal.y - p.y);
    if (distance(start) <= radius) return [];
    if (solid(start.x, start.y)) return null;

    // Interactions also stop short of walkable plants rather than standing on them.
    const occupied = solid(goal.x, goal.y);
    if (occupied && radius === 0) return null;
    const reach = occupied || radius > 40 ? radius : 0;
    function endpoint(from) {
      if (!reach) return { x: goal.x, y: goal.y };
      const d = distance(from);
      if (d <= reach) return { x: from.x, y: from.y };
      const at = r => ({ x: goal.x + (from.x - goal.x) * r / d, y: goal.y + (from.y - goal.y) * r / d });
      const end = at(reach * 0.999999);
      return solid(end.x, end.y) ? at(reach) : end;
    }

    // Probe either side of the route, then check the line at subpixel
    // intervals wherever it grazes a tree, a bridge corner or a riverbank.
    function clear(a, b) {
      const dx = b.x - a.x, dy = b.y - a.y;
      const n = Math.ceil(Math.hypot(dx, dy) / 3);
      if (!n) return true;
      let checked = 0;
      for (let i = 0; i <= n; i++) {
        const x = a.x + dx * i / n, y = a.y + dy * i / n;
        if (solid(x, y)) return false;
        if (solid(x + 4, y) || solid(x - 4, y) || solid(x, y + 4) || solid(x, y - 4)) {
          const end = Math.min(i + 1, n);
          for (let t = Math.max(checked, i - 1); t < end; t += 0.16) {
            if (solid(a.x + dx * t / n, a.y + dy * t / n)) return false;
          }
          checked = end;
        }
      }
      return true;
    }

    const target = endpoint(start);
    if (!solid(target.x, target.y) && clear(start, target)) return [target];
    if (occupied) {
      // Reject taps deep in water before exploring the entire map.
      let accessible = false;
      for (let angle = 0; angle < 2 * Math.PI; angle += 3 / reach) {
        if (!solid(goal.x + reach * Math.cos(angle), goal.y + reach * Math.sin(angle))) {
          accessible = true;
          break;
        }
      }
      if (!accessible) return null;
    }

    // Pull the path taut. Exponential lookahead skips long straight runs.
    function smooth(node, end) {
      const path = [end];
      for (let p = node; p; p = p.parent) path.push(p);
      path.push(start);
      const result = [];
      let i = path.length - 1;
      while (i > 0) {
        let good = i, bad = -1;
        for (let jump = 1; good > 0; jump *= 2) {
          const j = Math.max(0, i - jump);
          if (!clear(path[i], path[j])) {
            bad = j;
            break;
          }
          good = j;
        }
        if (good === i) return null;
        while (good - bad > 1) {
          const j = (good + bad) >> 1;
          if (clear(path[i], path[j])) good = j;
          else bad = j;
        }
        const { x, y } = path[good];
        if (x !== path[i].x || y !== path[i].y) result.push({ x, y });
        i = good;
      }
      return result;
    }

    function search(strict, step = 32) {
      const cols = 2 * Math.floor(6848 / step) + 1;
      const rows = 2 * Math.floor(7104 / step) + 1;
      const center = (cols * rows - 1) / 2;
      const directions = [
        [-step, 0], [step, 0], [0, -step], [0, step],
        [-step, -step], [-step, step], [step, -step], [step, step],
      ];
      const heap = [];
      const costs = new Float64Array(cols * rows).fill(Infinity);

      function visit(x, y, parent, cost) {
        if (Math.abs(x) > 6848 || Math.abs(y) > 7104) return;
        const index = center + (x + cols * y) / step;
        if (costs[index] <= cost) return;
        if (solid(x, y)) {
          costs[index] = -1;
          return;
        }
        if (!parent || strict || (x !== parent.x && y !== parent.y &&
            (solid(x, parent.y) || solid(parent.x, y)))) {
          if (!clear(parent || start, { x, y })) return;
        } else if (solid((parent.x + x) / 2, (parent.y + y) / 2)) return;

        costs[index] = cost;
        const dx = Math.abs(goal.x - x), dy = Math.abs(goal.y - y);
        const octile = Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
        const rank = cost + 1.08 * octile;
        push(heap, { x, y, index, parent, cost, rank });
      }

      // Seed the grid with visible neighbors so fractional starts stay exact.
      const sx = Math.round(start.x / step) * step;
      const sy = Math.round(start.y / step) * step;
      const span = step*2;
      for (let x = sx - span; x <= sx + span; x += step) {
        for (let y = sy - span; y <= sy + span; y += step) {
          visit(x, y, null, Math.hypot(x - start.x, y - start.y));
        }
      }
      let expanded = 0;
      while (heap.length) {
        const node = pop(heap);
        if (costs[node.index] < 0) continue;
        costs[node.index] = -1;
        expanded++;
        if (distance(node) <= reach + step*3) {
          const end = endpoint(node);
          if (clear(node, end)) {
            const path = smooth(node, end);
            // A shallow graze may escape the midpoint test. Recheck edges densely.
            return path || (strict ? null : search(true, step));
          }
        }
        for (const [dx, dy] of directions) {
          const delta = dx && dy ? step * Math.SQRT2 : step;
          visit(node.x + dx, node.y + dy, node, node.cost + delta);
        }
      }
      // A narrow starting gap can lie entirely between grid points.
      return expanded < 32 && step > 8 ? search(strict, step / 2) : null;
    }

    return search(false);
  };
})();
