import type {
  AuxiliaryObject,
  Constraint,
  GeoDsl,
  GeoObject,
  PointInit,
} from "./types";

type ValidationResult =
  | { ok: true; dsl: GeoDsl }
  | { ok: false; error: string };

// 判断值是否为普通对象。
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// 判断值是否为有限数字。
function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

// 判断值是否为非空字符串。
function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

// 读取指定长度的字符串数组。
function readStringTuple(value: unknown, length: number): string[] | null {
  if (
    !Array.isArray(value) ||
    value.length !== length ||
    !value.every((item) => typeof item === "string")
  ) {
    return null;
  }

  return value as string[];
}

// 校验单个几何对象，引用 id 是否存在留到渲染阶段处理。
function validateObject(
  value: unknown,
  index: number,
): { ok: true; object: GeoObject } | { ok: false; error: string } {
  const path = `objects[${index}]`;

  if (!isRecord(value)) {
    return { ok: false, error: `${path} 必须是对象` };
  }

  if (typeof value.type !== "string") {
    return {
      ok: false,
      error: `${path}.type 不合法: '${String(value.type)}'`,
    };
  }

  switch (value.type) {
    case "segment": {
      const between = readStringTuple(value.between, 2);

      if (!between) {
        return {
          ok: false,
          error: `${path}.between 必须是长度为 2 的字符串数组`,
        };
      }

      return {
        ok: true,
        object: { type: "segment", between: [between[0], between[1]] },
      };
    }

    case "line": {
      const through = readStringTuple(value.through, 2);

      if (!through) {
        return {
          ok: false,
          error: `${path}.through 必须是长度为 2 的字符串数组`,
        };
      }

      return {
        ok: true,
        object: { type: "line", through: [through[0], through[1]] },
      };
    }

    case "circle": {
      if (!isNonEmptyString(value.id)) {
        return { ok: false, error: `${path}.id 必须是非空字符串` };
      }
      if (!isNonEmptyString(value.center)) {
        return { ok: false, error: `${path}.center 必须是非空字符串` };
      }
      if (!isNonEmptyString(value.through)) {
        return { ok: false, error: `${path}.through 必须是非空字符串` };
      }

      return {
        ok: true,
        object: {
          type: "circle",
          id: value.id,
          center: value.center,
          through: value.through,
        },
      };
    }

    case "midpoint": {
      const of = readStringTuple(value.of, 2);

      if (!isNonEmptyString(value.id)) {
        return { ok: false, error: `${path}.id 必须是非空字符串` };
      }
      if (!of) {
        return {
          ok: false,
          error: `${path}.of 必须是长度为 2 的字符串数组`,
        };
      }

      return {
        ok: true,
        object: {
          type: "midpoint",
          id: value.id,
          of: [of[0], of[1]],
        },
      };
    }

    case "foot": {
      const on = readStringTuple(value.on, 2);

      if (!isNonEmptyString(value.id)) {
        return { ok: false, error: `${path}.id 必须是非空字符串` };
      }
      if (!isNonEmptyString(value.from)) {
        return { ok: false, error: `${path}.from 必须是非空字符串` };
      }
      if (!on) {
        return {
          ok: false,
          error: `${path}.on 必须是长度为 2 的字符串数组`,
        };
      }

      return {
        ok: true,
        object: {
          type: "foot",
          id: value.id,
          from: value.from,
          on: [on[0], on[1]],
        },
      };
    }

    case "circumcenter": {
      const of = readStringTuple(value.of, 3);

      if (!isNonEmptyString(value.id)) {
        return { ok: false, error: `${path}.id 必须是非空字符串` };
      }
      if (!of) {
        return {
          ok: false,
          error: `${path}.of 必须是长度为 3 的字符串数组`,
        };
      }

      return {
        ok: true,
        object: {
          type: "circumcenter",
          id: value.id,
          of: [of[0], of[1], of[2]],
        },
      };
    }

    case "intersectionLineCircle": {
      const line = readStringTuple(value.line, 2);

      if (!isNonEmptyString(value.id)) {
        return { ok: false, error: `${path}.id 必须是非空字符串` };
      }
      if (!line) {
        return {
          ok: false,
          error: `${path}.line 必须是长度为 2 的字符串数组`,
        };
      }
      if (!isNonEmptyString(value.circle)) {
        return { ok: false, error: `${path}.circle 必须是非空字符串` };
      }
      if (value.exclude !== undefined && !isNonEmptyString(value.exclude)) {
        return {
          ok: false,
          error: `${path}.exclude 必须是字符串`,
        };
      }

      return {
        ok: true,
        object: {
          type: "intersectionLineCircle",
          id: value.id,
          line: [line[0], line[1]],
          circle: value.circle,
          ...(value.exclude === undefined ? {} : { exclude: value.exclude }),
        },
      };
    }

    default:
      return {
        ok: false,
        error: `${path}.type 不合法: '${value.type}'`,
      };
  }
}

// 手写校验并规范化 DSL，缺失的可选字段使用默认值。
export function validateDsl(raw: unknown): ValidationResult {
  if (!isRecord(raw)) {
    return { ok: false, error: "DSL 必须是 JSON 对象" };
  }

  const metaRaw = "meta" in raw ? raw.meta : { has_axis: false };

  if (!isRecord(metaRaw)) {
    return { ok: false, error: "meta 必须是对象" };
  }
  if (typeof metaRaw.has_axis !== "boolean") {
    return { ok: false, error: "meta.has_axis 必须是 boolean" };
  }

  if (!("points" in raw)) {
    return { ok: false, error: "缺少 points" };
  }

  if (!Array.isArray(raw.points)) {
    return { ok: false, error: "points 必须是数组" };
  }

  const points: PointInit[] = [];

  for (let index = 0; index < raw.points.length; index++) {
    const value = raw.points[index];
    const path = `points[${index}]`;

    if (!isRecord(value)) {
      return { ok: false, error: `${path} 必须是对象` };
    }
    if (!isNonEmptyString(value.id)) {
      return { ok: false, error: `${path}.id 必须是非空字符串` };
    }
    if (!Array.isArray(value.initial) || value.initial.length !== 2) {
      return {
        ok: false,
        error: `${path}.initial 必须是长度为 2 的数字数组`,
      };
    }

    const [x, y] = value.initial;

    if (!isFiniteNumber(x) || !isFiniteNumber(y)) {
      return {
        ok: false,
        error: `${path}.initial 必须是长度为 2 的数字数组`,
      };
    }

    points.push({ id: value.id, initial: [x, y] });
  }

  if (!("objects" in raw)) {
    return { ok: false, error: "缺少 objects" };
  }

  if (!Array.isArray(raw.objects)) {
    return { ok: false, error: "objects 必须是数组" };
  }

  const objects: GeoObject[] = [];

  for (let index = 0; index < raw.objects.length; index++) {
    const result = validateObject(raw.objects[index], index);

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    objects.push(result.object);
  }

  const constraintsRaw = "constraints" in raw ? raw.constraints : [];

  if (!Array.isArray(constraintsRaw)) {
    return { ok: false, error: "constraints 必须是数组" };
  }

  const constraints: Constraint[] = [];

  for (let index = 0; index < constraintsRaw.length; index++) {
    const value = constraintsRaw[index];
    const path = `constraints[${index}]`;

    if (!isRecord(value)) {
      return { ok: false, error: `${path} 必须是对象` };
    }
    if (value.kind !== "triangle_type") {
      return {
        ok: false,
        error: `${path}.kind 不合法: '${String(value.kind)}'`,
      };
    }

    const target = readStringTuple(value.target, 3);

    if (!target) {
      return {
        ok: false,
        error: `${path}.target 必须是长度为 3 的字符串数组`,
      };
    }
    if (
      value.value !== "acute" &&
      value.value !== "obtuse" &&
      value.value !== "right"
    ) {
      return {
        ok: false,
        error: `${path}.value 不合法: '${String(value.value)}'`,
      };
    }

    constraints.push({
      kind: "triangle_type",
      target: [target[0], target[1], target[2]],
      value: value.value,
    });
  }

  const draggableRaw = "draggable" in raw ? raw.draggable : [];

  if (
    !Array.isArray(draggableRaw) ||
    !draggableRaw.every((item) => typeof item === "string")
  ) {
    return { ok: false, error: "draggable 必须是字符串数组" };
  }

  const auxiliaryRaw = "auxiliary" in raw ? raw.auxiliary : [];

  if (!Array.isArray(auxiliaryRaw)) {
    return { ok: false, error: "auxiliary 必须是数组" };
  }

  const auxiliary: AuxiliaryObject[] = [];

  for (let index = 0; index < auxiliaryRaw.length; index++) {
    const value = auxiliaryRaw[index];
    const path = `auxiliary[${index}]`;

    if (!isRecord(value)) {
      return { ok: false, error: `${path} 必须是对象` };
    }
    if (!isNonEmptyString(value.id)) {
      return { ok: false, error: `${path}.id 必须是非空字符串` };
    }
    if (value.type !== "segment") {
      return {
        ok: false,
        error: `${path}.type 不合法: '${String(value.type)}'`,
      };
    }

    const between = readStringTuple(value.between, 2);

    if (!between) {
      return {
        ok: false,
        error: `${path}.between 必须是长度为 2 的字符串数组`,
      };
    }
    if (value.preset !== undefined && typeof value.preset !== "boolean") {
      return { ok: false, error: `${path}.preset 必须是 boolean` };
    }

    auxiliary.push({
      id: value.id,
      type: "segment",
      between: [between[0], between[1]],
      ...(value.preset === undefined ? {} : { preset: value.preset }),
    });
  }

  return {
    ok: true,
    dsl: {
      meta: { has_axis: metaRaw.has_axis },
      points,
      objects,
      constraints,
      draggable: [...draggableRaw],
      auxiliary,
    },
  };
}
