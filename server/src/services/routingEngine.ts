import { DatabaseSync } from 'node:sqlite';
import type { PlannedRoute, RouteLegSummary, RouteStep } from '../types/metro.js';

interface SeqNodeRow {
  line_id: string;
  branch_id: string;
  branch_label: string;
  sequence_order: number;
  station_id: string;
  station_name: string;
  latitude: number | null;
  longitude: number | null;
  is_underground: number;
  segment_minutes_to_next: number;
  segment_km_to_next: number;
  is_loop: number;
  line_name: string;
  color_hex: string;
  text_color_hex: string;
  network_id: string;
  network_short_name: string;
}

interface InterchangeRow {
  from_station_id: string;
  from_line_id: string;
  to_station_id: string;
  to_line_id: string;
  walk_minutes: number;
  transfer_type: string;
  instructions: string;
}

interface GraphEdge {
  toKey: string;
  cost: number;
  minutes: number;
  isInterchange: boolean;
  isBranchSwitch: boolean;
  interchangeInfo?: {
    walkMinutes: number;
    transferType: string;
    instructions: string;
  };
  directionTerminus?: string;
}

interface RoutingOptions {
  interchangePenaltyMinutes: number;
  penalizedNodeKeys?: Set<string>;
  penalizedEdgePairs?: Set<string>;
}

class MinHeap<T> {
  private items: Array<{ priority: number; value: T }> = [];
  get size() {
    return this.items.length;
  }
  push(priority: number, value: T) {
    this.items.push({ priority, value });
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[parent].priority <= this.items[i].priority) break;
      [this.items[parent], this.items[i]] = [this.items[i], this.items[parent]];
      i = parent;
    }
  }
  pop(): T | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0].value;
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      const n = this.items.length;
      while (true) {
        let smallest = i;
        const left = 2 * i + 1;
        const right = 2 * i + 2;
        if (left < n && this.items[left].priority < this.items[smallest].priority) smallest = left;
        if (right < n && this.items[right].priority < this.items[smallest].priority) smallest = right;
        if (smallest === i) break;
        [this.items[i], this.items[smallest]] = [this.items[smallest], this.items[i]];
        i = smallest;
      }
    }
    return top;
  }
}

export class RoutingError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 400,
    public readonly code: string = 'ROUTING_ERROR',
  ) {
    super(message);
  }
}

export class RoutingEngine {
  private nodesByKey = new Map<string, SeqNodeRow>();
  private keysByStation = new Map<string, string[]>();
  private branchEndpoints = new Map<string, { startName: string; endName: string; isLoop: boolean }>();
  private adjacency = new Map<string, GraphEdge[]>();

  constructor(private readonly db: DatabaseSync) {
    this.buildGraph();
  }

  private nodeKey(stationId: string, lineId: string, branchId: string): string {
    return `${stationId}::${lineId}::${branchId}`;
  }

  private buildGraph(): void {
    const rows = this.db
      .prepare(`
        SELECT
          ls.line_id, ls.branch_id, ls.branch_label, ls.sequence_order, ls.station_id,
          s.name AS station_name, s.latitude, s.longitude, s.is_underground,
          ls.segment_minutes_to_next, ls.segment_km_to_next, ls.is_loop,
          l.name AS line_name, l.color_hex, l.text_color_hex, l.network_id,
          n.short_name AS network_short_name
        FROM line_sequences ls
        JOIN stations s ON s.id = ls.station_id
        JOIN lines l ON l.id = ls.line_id
        JOIN networks n ON n.id = l.network_id
        ORDER BY ls.line_id, ls.branch_id, ls.sequence_order
      `)
      .all() as unknown as SeqNodeRow[];

    const byBranch = new Map<string, SeqNodeRow[]>();
    const keysByStationLine = new Map<string, string[]>();

    for (const row of rows) {
      const k = this.nodeKey(row.station_id, row.line_id, row.branch_id);
      // Handle loop terminus appearing at both index 0 and last index on same branch: keep primary key
      if (!this.nodesByKey.has(k)) {
        this.nodesByKey.set(k, row);
        const stKeys = this.keysByStation.get(row.station_id) ?? [];
        stKeys.push(k);
        this.keysByStation.set(row.station_id, stKeys);

        const slKey = `${row.station_id}::${row.line_id}`;
        const slList = keysByStationLine.get(slKey) ?? [];
        slList.push(k);
        keysByStationLine.set(slKey, slList);
      }

      const branchKey = `${row.line_id}::${row.branch_id}`;
      const list = byBranch.get(branchKey) ?? [];
      list.push(row);
      byBranch.set(branchKey, list);
    }

    const addEdge = (fromKey: string, edge: GraphEdge) => {
      const list = this.adjacency.get(fromKey) ?? [];
      list.push(edge);
      this.adjacency.set(fromKey, list);
    };

    // 1. Sequential ride edges along each line/branch
    for (const [branchKey, branchNodes] of byBranch.entries()) {
      const first = branchNodes[0];
      const last = branchNodes[branchNodes.length - 1];
      const isLoop = Boolean(first.is_loop);
      this.branchEndpoints.set(branchKey, {
        startName: first.station_name,
        endName: last.station_name,
        isLoop,
      });

      for (let i = 0; i < branchNodes.length - 1; i++) {
        const curr = branchNodes[i];
        const next = branchNodes[i + 1];
        const fromKey = this.nodeKey(curr.station_id, curr.line_id, curr.branch_id);
        const toKey = this.nodeKey(next.station_id, next.line_id, next.branch_id);
        const mins = curr.segment_minutes_to_next > 0 ? curr.segment_minutes_to_next : 2.1;

        addEdge(fromKey, {
          toKey,
          cost: mins,
          minutes: mins,
          isInterchange: false,
          isBranchSwitch: false,
          directionTerminus: isLoop ? 'Cyber City Loop' : last.station_name,
        });

        if (!isLoop) {
          addEdge(toKey, {
            toKey: fromKey,
            cost: mins,
            minutes: mins,
            isInterchange: false,
            isBranchSwitch: false,
            directionTerminus: first.station_name,
          });
        }
      }
    }

    // 2. Same-line branch switches (e.g. Blue Yamuna Bank main <-> vaishali, Green Ashok Park Main, Pink Maujpur/Majlis Park, Rapid Sikanderpur)
    for (const [, keys] of keysByStationLine.entries()) {
      if (keys.length < 2) continue;
      for (let i = 0; i < keys.length; i++) {
        for (let j = 0; j < keys.length; j++) {
          if (i === j) continue;
          addEdge(keys[i], {
            toKey: keys[j],
            cost: 1.5,
            minutes: 1.5,
            isInterchange: false,
            isBranchSwitch: true,
          });
        }
      }
    }

    // 3. Explicit verified cross-line & cross-network interchanges
    const interchangeRows = this.db
      .prepare(`
        SELECT from_station_id, from_line_id, to_station_id, to_line_id, walk_minutes, transfer_type, instructions
        FROM interchanges
      `)
      .all() as unknown as InterchangeRow[];

    for (const ix of interchangeRows) {
      const fromKeys = keysByStationLine.get(`${ix.from_station_id}::${ix.from_line_id}`) ?? [];
      const toKeys = keysByStationLine.get(`${ix.to_station_id}::${ix.to_line_id}`) ?? [];
      for (const fk of fromKeys) {
        for (const tk of toKeys) {
          addEdge(fk, {
            toKey: tk,
            cost: ix.walk_minutes,
            minutes: ix.walk_minutes,
            isInterchange: true,
            isBranchSwitch: false,
            interchangeInfo: {
              walkMinutes: ix.walk_minutes,
              transferType: ix.transfer_type,
              instructions: ix.instructions,
            },
          });
        }
      }
    }
  }

  private findShortestPath(
    fromStationId: string,
    toStationId: string,
    options: RoutingOptions,
  ): Array<{ key: string; viaEdge?: GraphEdge }> | null {
    const startKeys = this.keysByStation.get(fromStationId);
    const goalKeys = new Set(this.keysByStation.get(toStationId) ?? []);
    if (!startKeys || startKeys.length === 0 || goalKeys.size === 0) return null;

    const dist = new Map<string, number>();
    const prev = new Map<string, { parentKey: string; edge: GraphEdge }>();
    const heap = new MinHeap<string>();

    for (const sk of startKeys) {
      dist.set(sk, 0);
      heap.push(0, sk);
    }

    let bestGoalKey: string | null = null;

    while (heap.size > 0) {
      const u = heap.pop()!;
      if (goalKeys.has(u)) {
        bestGoalKey = u;
        break;
      }

      const currentDist = dist.get(u) ?? Infinity;
      const edges = this.adjacency.get(u) ?? [];

      for (const edge of edges) {
        let edgeCost = edge.cost;
        if (edge.isInterchange) {
          edgeCost += options.interchangePenaltyMinutes;
        }
        if (options.penalizedNodeKeys?.has(edge.toKey)) {
          edgeCost += 14;
        }
        if (options.penalizedEdgePairs?.has(`${u}->${edge.toKey}`)) {
          edgeCost += 18;
        }

        const alt = currentDist + edgeCost;
        if (alt < (dist.get(edge.toKey) ?? Infinity)) {
          dist.set(edge.toKey, alt);
          prev.set(edge.toKey, { parentKey: u, edge });
          heap.push(alt, edge.toKey);
        }
      }
    }

    if (!bestGoalKey) return null;

    const path: Array<{ key: string; viaEdge?: GraphEdge }> = [];
    let curr: string | undefined = bestGoalKey;
    while (curr) {
      const p = prev.get(curr);
      path.push({ key: curr, viaEdge: p?.edge });
      curr = p?.parentKey;
    }
    path.reverse();
    return path;
  }

  private materializeRoute(
    rawPath: Array<{ key: string; viaEdge?: GraphEdge }>,
    kind: PlannedRoute['kind'],
    label: string,
  ): PlannedRoute {
    // Collapse redundant consecutive same-station branch switches at start/end or mid-journey
    const cleaned: Array<{ key: string; viaEdge?: GraphEdge }> = [];
    for (let i = 0; i < rawPath.length; i++) {
      const item = rawPath[i];
      const node = this.nodesByKey.get(item.key)!;
      if (
        cleaned.length > 0 &&
        this.nodesByKey.get(cleaned[cleaned.length - 1].key)!.station_id === node.station_id &&
        item.viaEdge?.isBranchSwitch
      ) {
        // Keep the branch we are entering so direction/terminus reflects upcoming ride, unless it's the final node
        if (i < rawPath.length - 1) {
          cleaned[cleaned.length - 1] = {
            key: item.key,
            viaEdge: cleaned[cleaned.length - 1].viaEdge,
          };
        }
        continue;
      }
      cleaned.push(item);
    }

    const steps: RouteStep[] = [];
    let cumulativeMinutes = 0;

    for (let i = 0; i < cleaned.length; i++) {
      const item = cleaned[i];
      const node = this.nodesByKey.get(item.key)!;
      const nextItem = cleaned[i + 1];

      if (i > 0 && item.viaEdge) {
        cumulativeMinutes += item.viaEdge.minutes;
      }

      // Determine riding direction terminus from the next ride edge or previous ride edge
      let directionTerminus = node.branch_label;
      if (nextItem?.viaEdge && !nextItem.viaEdge.isInterchange && nextItem.viaEdge.directionTerminus) {
        directionTerminus = nextItem.viaEdge.directionTerminus;
      } else if (item.viaEdge?.directionTerminus) {
        directionTerminus = item.viaEdge.directionTerminus;
      } else {
        const ep = this.branchEndpoints.get(`${node.line_id}::${node.branch_id}`);
        if (ep) directionTerminus = ep.isLoop ? 'Cyber City Loop' : ep.endName;
      }

      const isIx = Boolean(item.viaEdge?.isInterchange);
      steps.push({
        stepIndex: i,
        stationId: node.station_id,
        stationName: node.station_name,
        lineId: node.line_id,
        lineName: node.line_name,
        lineColorHex: node.color_hex,
        lineTextColorHex: node.text_color_hex,
        networkId: node.network_id,
        networkShortName: node.network_short_name,
        directionTerminus,
        isUnderground: Boolean(node.is_underground),
        latitude: node.latitude,
        longitude: node.longitude,
        minutesFromStart: Math.round(cumulativeMinutes),
        isInterchangeFromPrevious: isIx,
        interchangeInstructions: item.viaEdge?.interchangeInfo?.instructions,
        walkMinutes: item.viaEdge?.interchangeInfo?.walkMinutes,
      });
    }

    // Build leg summaries grouped by continuous line ride
    const legs: RouteLegSummary[] = [];
    let legStartIdx = 0;
    for (let i = 1; i <= steps.length; i++) {
      const isEnd = i === steps.length;
      const isLineChange = !isEnd && steps[i].isInterchangeFromPrevious;
      if (isEnd || isLineChange) {
        const firstStep = steps[legStartIdx];
        const lastStep = steps[i - 1];
        const stopCount = Math.max(1, i - 1 - legStartIdx);
        const legMinutes = Math.max(1, lastStep.minutesFromStart - firstStep.minutesFromStart);
        const nextStep = !isEnd ? steps[i] : undefined;

        legs.push({
          lineId: firstStep.lineId,
          lineName: firstStep.lineName,
          lineColorHex: firstStep.lineColorHex,
          lineTextColorHex: firstStep.lineTextColorHex,
          networkShortName: firstStep.networkShortName,
          directionLabel: `Towards ${firstStep.directionTerminus}`,
          fromStationId: firstStep.stationId,
          fromStationName: firstStep.stationName,
          toStationId: lastStep.stationId,
          toStationName: lastStep.stationName,
          stopCount,
          estimatedMinutes: legMinutes,
          interchangeAfter: nextStep
            ? {
                atStationName: lastStep.stationName,
                toStationName: nextStep.stationName,
                toLineName: nextStep.lineName,
                walkMinutes: nextStep.walkMinutes ?? 4,
                transferType: 'interchange',
                instructions:
                  nextStep.interchangeInstructions ??
                  `Change to ${nextStep.lineName} at ${nextStep.stationName}.`,
              }
            : undefined,
        });
        legStartIdx = i;
      }
    }

    const linesMap = new Map<string, PlannedRoute['linesInvolved'][number]>();
    const networksSet = new Set<string>();
    for (const s of steps) {
      networksSet.add(s.networkShortName);
      if (!linesMap.has(s.lineId)) {
        linesMap.set(s.lineId, {
          id: s.lineId,
          name: s.lineName,
          colorHex: s.lineColorHex,
          textColorHex: s.lineTextColorHex,
        });
      }
    }

    const interchangeCount = steps.filter((s) => s.isInterchangeFromPrevious).length;
    const boarding = steps[0];
    const dest = steps[steps.length - 1];

    return {
      id: `${kind}-${boarding.stationId}-${dest.stationId}-${steps.length}`,
      kind,
      label,
      boardingStationId: boarding.stationId,
      boardingStationName: boarding.stationName,
      destinationStationId: dest.stationId,
      destinationStationName: dest.stationName,
      totalStops: Math.max(0, steps.length - 1 - interchangeCount),
      totalMinutes: Math.max(2, Math.round(cumulativeMinutes)),
      interchangeCount,
      networksInvolved: Array.from(networksSet),
      linesInvolved: Array.from(linesMap.values()),
      legs,
      steps,
    };
  }

  planRoutes(boardingStationId: string, destinationStationId: string): PlannedRoute[] {
    if (!boardingStationId || !destinationStationId) {
      throw new RoutingError('Both boarding and destination stations are required.', 400, 'MISSING_STATIONS');
    }
    if (boardingStationId === destinationStationId) {
      throw new RoutingError(
        'Boarding and destination stations cannot be the same.',
        400,
        'SAME_STATION',
      );
    }
    if (!this.keysByStation.has(boardingStationId)) {
      throw new RoutingError(`Unknown boarding station: ${boardingStationId}`, 404, 'STATION_NOT_FOUND');
    }
    if (!this.keysByStation.has(destinationStationId)) {
      throw new RoutingError(`Unknown destination station: ${destinationStationId}`, 404, 'STATION_NOT_FOUND');
    }

    // 1. Recommended route (balanced travel time + realistic 5-min interchange penalty)
    const recommendedRaw = this.findShortestPath(boardingStationId, destinationStationId, {
      interchangePenaltyMinutes: 5,
    });
    if (!recommendedRaw) {
      throw new RoutingError(
        'No operational metro route found between the selected stations.',
        422,
        'NO_ROUTE_FOUND',
      );
    }

    const routes: PlannedRoute[] = [];
    const seenSignatures = new Set<string>();
    const signatureOf = (r: PlannedRoute) =>
      r.steps.map((s) => `${s.stationId}:${s.lineId}`).join('>');

    const rec = this.materializeRoute(recommendedRaw, 'recommended', 'Recommended Route');
    routes.push(rec);
    seenSignatures.add(signatureOf(rec));

    // 2. Fewest interchanges route (high interchange penalty = 25 min)
    const fewestRaw = this.findShortestPath(boardingStationId, destinationStationId, {
      interchangePenaltyMinutes: 25,
    });
    if (fewestRaw) {
      const fewest = this.materializeRoute(fewestRaw, 'fewest_interchanges', 'Fewest Interchanges');
      if (!seenSignatures.has(signatureOf(fewest))) {
        routes.push(fewest);
        seenSignatures.add(signatureOf(fewest));
      }
    }

    // 3. Alternative corridor route (penalize mid-route hubs & edges of the recommended path)
    const penalizedNodes = new Set<string>();
    const penalizedEdges = new Set<string>();
    for (let i = 1; i < recommendedRaw.length - 1; i++) {
      if (recommendedRaw[i].viaEdge?.isInterchange) {
        penalizedNodes.add(recommendedRaw[i].key);
        penalizedNodes.add(recommendedRaw[i - 1].key);
      }
      penalizedEdges.add(`${recommendedRaw[i - 1].key}->${recommendedRaw[i].key}`);
    }

    const altRaw = this.findShortestPath(boardingStationId, destinationStationId, {
      interchangePenaltyMinutes: 6,
      penalizedNodeKeys: penalizedNodes,
      penalizedEdgePairs: penalizedEdges,
    });
    if (altRaw) {
      const alt = this.materializeRoute(altRaw, 'alternative', 'Alternative Corridor');
      if (!seenSignatures.has(signatureOf(alt)) && alt.totalMinutes <= rec.totalMinutes * 1.55 + 15) {
        routes.push(alt);
        seenSignatures.add(signatureOf(alt));
      }
    }

    return routes;
  }
}
