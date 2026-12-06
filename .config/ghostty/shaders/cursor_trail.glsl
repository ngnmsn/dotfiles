// カーソルが離れた位置へ移動したとき、移動元から移動先へ残像を伸ばし、
// 移動先へ吸い込まれるように消していく。
// 色はカーソル色 (iCurrentCursorColor) を使うので、テーマの切り替えに追従する。
//
// 座標は Shadertoy と同じく左下が原点・y が上向き。
// iCurrentCursor / iPreviousCursor の xy は矩形の左上の角、zw は幅と高さ。

const float DURATION = 0.2;  // 残像が消えるまでの秒数
const float OPACITY  = 0.6;  // 残像の最大の濃さ
const float MIN_JUMP = 1.0;  // 行の高さの何倍以上動いたら残像を出すか (1文字ずつのタイピングでは出さない)
const float MAX_JUMP = 10.0; // 行の高さの何倍より遠ければ残像を出さないか (横なら約2文字で行の高さ1つ分)。
                             // herdr のペインの切り替えは Ghostty からは画面を横切る移動に見え、
                             // 画面に線が残って邪魔なので出さない

float sdBox(vec2 p, vec2 halfSize) {
    vec2 d = abs(p) - halfSize;
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}

// 半サイズ halfSize の矩形を from から to まで動かした軌跡までの符号付き距離。
// 距離は移動の割合 t について凸なので、三分探索で最小値を求める。
float sdSweptBox(vec2 p, vec2 from, vec2 to, vec2 halfSize) {
    float lo = 0.0;
    float hi = 1.0;
    for (int i = 0; i < 24; i++) {
        float m1 = lo + (hi - lo) / 3.0;
        float m2 = hi - (hi - lo) / 3.0;
        float d1 = sdBox(p - mix(from, to, m1), halfSize);
        float d2 = sdBox(p - mix(from, to, m2), halfSize);
        if (d1 < d2) {
            hi = m2;
        } else {
            lo = m1;
        }
    }
    return sdBox(p - mix(from, to, (lo + hi) * 0.5), halfSize);
}

vec2 rectCenter(vec4 r) {
    return vec2(r.x + r.z * 0.5, r.y - r.w * 0.5);
}

float easeOutCubic(float x) {
    return 1.0 - pow(1.0 - x, 3.0);
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
    vec4 term = texture(iChannel0, fragCoord / iResolution.xy);
    fragColor = term;

    // アニメーション中以外は何もしない (アイドル時の負荷を抑える)
    float elapsed = iTime - iTimeCursorChange;
    if (iFocus == 0 || elapsed >= DURATION || iPreviousCursor.z <= 0.0) {
        return;
    }

    vec2 head = rectCenter(iCurrentCursor);
    vec2 prev = rectCenter(iPreviousCursor);
    float jump = distance(head, prev);
    if (jump < iCurrentCursor.w * MIN_JUMP || jump > iCurrentCursor.w * MAX_JUMP) {
        return;
    }

    // bar カーソルでも縦移動の残像が細くなりすぎないよう、幅に下限を設ける
    vec2 halfSize = iCurrentCursor.zw * 0.5;
    halfSize.x = max(halfSize.x, halfSize.y * 0.25);

    float progress = clamp(elapsed / DURATION, 0.0, 1.0);
    vec2 tail = mix(prev, head, easeOutCubic(progress));

    float d = sdSweptBox(fragCoord, tail, head, halfSize);
    float alpha = OPACITY * (1.0 - progress) * clamp(0.5 - d, 0.0, 1.0);

    // カーソル本体の上には重ねない
    if (sdBox(fragCoord - head, iCurrentCursor.zw * 0.5) < 0.0) {
        alpha = 0.0;
    }

    fragColor = term * (1.0 - alpha) + vec4(iCurrentCursorColor.rgb * alpha, alpha);
}
