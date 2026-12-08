"""
Compact, zero-dependency QR Code generator (Byte mode, ECC Level L, Versions 1-6).
Generates spec-compliant QR matrices, crisp SVG markup, and uncompressed PNG bytes.
"""
import struct
import zlib

# GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
_EXP = [0] * 512
_LOG = [0] * 256
_x = 1
for _i in range(255):
    _EXP[_i] = _x
    _LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    _EXP[_i] = _EXP[_i - 255]


def _gf_mul(a, b):
    if a == 0 or b == 0:
        return 0
    return _EXP[_LOG[a] + _LOG[b]]


def _rs_gen_poly(degree):
    poly = [1]
    for i in range(degree):
        nxt = [0] * (len(poly) + 1)
        root = _EXP[i]
        for j, coeff in enumerate(poly):
            nxt[j] ^= coeff
            nxt[j + 1] ^= _gf_mul(coeff, root)
        poly = nxt
    return poly


def _rs_encode(data, ec_len):
    gen = _rs_gen_poly(ec_len)
    rem = [0] * ec_len
    for b in data:
        factor = b ^ rem[0]
        rem = rem[1:] + [0]
        if factor != 0:
            for i in range(ec_len):
                rem[i] ^= _gf_mul(gen[i + 1], factor)
    return rem


# (version, total_codewords, ec_codewords_per_block, num_blocks, align_coords)
_VERSIONS_L = [
    (1, 26, 7, 1, []),
    (2, 44, 10, 1, [6, 18]),
    (3, 70, 15, 1, [6, 22]),
    (4, 100, 20, 1, [6, 26]),
    (5, 134, 26, 1, [6, 30]),
    (6, 172, 18, 2, [6, 34]),
]


def _pick_version(byte_len):
    for ver, total, ec_per_blk, blks, align in _VERSIONS_L:
        data_cap = total - ec_per_blk * blks
        # 4-bit mode + 8-bit length + 8*byte_len + up to 4 terminator bits
        needed_bytes = (4 + 8 + byte_len * 8 + 7) // 8
        if needed_bytes <= data_cap:
            return ver, total, ec_per_blk, blks, align
    raise ValueError("URL too long for QR version 1-6")


def _encode_codewords(payload_bytes, ver, total, ec_per_blk, blks):
    data_cap = total - ec_per_blk * blks
    bits = []

    def push_bits(val, n):
        for i in range(n - 1, -1, -1):
            bits.append((val >> i) & 1)

    push_bits(0b0100, 4)  # Byte mode
    push_bits(len(payload_bytes), 8)
    for b in payload_bytes:
        push_bits(b, 8)
    # Terminator
    term = min(4, data_cap * 8 - len(bits))
    push_bits(0, term)
    while len(bits) % 8 != 0:
        bits.append(0)

    data = []
    for i in range(0, len(bits), 8):
        val = 0
        for b in bits[i : i + 8]:
            val = (val << 1) | b
        data.append(val)

    pad_bytes = [0xEC, 0x11]
    pidx = 0
    while len(data) < data_cap:
        data.append(pad_bytes[pidx & 1])
        pidx += 1

    # Split into blocks and interleave
    blk_size = data_cap // blks
    data_blocks = []
    ec_blocks = []
    pos = 0
    for _ in range(blks):
        blk = data[pos : pos + blk_size]
        pos += blk_size
        data_blocks.append(blk)
        ec_blocks.append(_rs_encode(blk, ec_per_blk))

    out = []
    for i in range(blk_size):
        for blk in data_blocks:
            out.append(blk[i])
    for i in range(ec_per_blk):
        for ec in ec_blocks:
            out.append(ec[i])
    return out


def _format_bits(mask):
    # ECC Level L = 01, format = (01 << 3) | mask
    data = (0b01 << 3) | mask
    rem = data << 10
    gen = 0b10100110111
    for i in range(14, 9, -1):
        if rem & (1 << i):
            rem ^= gen << (i - 10)
    return ((data << 10) | rem) ^ 0b101010000010010


def make_qr_matrix(text):
    payload = text.encode("utf-8")
    ver, total, ec_per_blk, blks, align = _pick_version(len(payload))
    codewords = _encode_codewords(payload, ver, total, ec_per_blk, blks)
    size = 17 + 4 * ver

    mat = [[None] * size for _ in range(size)]
    is_func = [[False] * size for _ in range(size)]

    def set_func(r, c, val):
        if 0 <= r < size and 0 <= c < size:
            mat[r][c] = 1 if val else 0
            is_func[r][c] = True

    def draw_finder(r0, c0):
        for dr in range(-1, 8):
            for dc in range(-1, 8):
                r, c = r0 + dr, c0 + dc
                if 0 <= r < size and 0 <= c < size:
                    in_outer = 0 <= dr <= 6 and 0 <= dc <= 6
                    on_border = dr in (0, 6) or dc in (0, 6)
                    in_center = 2 <= dr <= 4 and 2 <= dc <= 4
                    set_func(r, c, in_outer and (on_border or in_center))

    draw_finder(0, 0)
    draw_finder(0, size - 7)
    draw_finder(size - 7, 0)

    # Timing patterns
    for i in range(8, size - 8):
        set_func(6, i, i % 2 == 0)
        set_func(i, 6, i % 2 == 0)

    # Alignment patterns
    for ar in align:
        for ac in align:
            if (ar == 6 and ac == 6) or (ar == 6 and ac == size - 7) or (ar == size - 7 and ac == 6):
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    val = max(abs(dr), abs(dc)) != 1
                    set_func(ar + dr, ac + dc, val)

    # Dark module + reserve format info areas
    set_func(size - 8, 8, 1)
    for i in range(9):
        if not is_func[8][i]:
            set_func(8, i, 0)
        if not is_func[i][8]:
            set_func(i, 8, 0)
    for i in range(size - 8, size):
        if not is_func[8][i]:
            set_func(8, i, 0)
        if not is_func[i][8]:
            set_func(i, 8, 0)

    # Place data bits in zigzag
    bit_stream = []
    for cw in codewords:
        for i in range(7, -1, -1):
            bit_stream.append((cw >> i) & 1)

    bidx = 0
    up = True
    col = size - 1
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if up else range(size)
        for r in rows:
            for dc in (0, -1):
                c = col + dc
                if not is_func[r][c]:
                    mat[r][c] = bit_stream[bidx] if bidx < len(bit_stream) else 0
                    bidx += 1
        col -= 2
        up = not up

    # Apply mask 0: (r + c) % 2 == 0 (clean & fast, great visual balance)
    mask = 0
    for r in range(size):
        for c in range(size):
            if not is_func[r][c] and ((r + c) % 2 == 0):
                mat[r][c] ^= 1

    # Write format bits
    fbits = _format_bits(mask)
    for i in range(6):
        mat[8][i] = (fbits >> (14 - i)) & 1
        mat[i][8] = (fbits >> i) & 1
    mat[8][7] = (fbits >> 8) & 1
    mat[8][8] = (fbits >> 7) & 1
    mat[7][8] = (fbits >> 6) & 1
    for i in range(6):
        mat[5 - i][8] = (fbits >> (9 + i)) & 1
    for i in range(8):
        mat[8][size - 8 + i] = (fbits >> (7 - i)) & 1
    for i in range(7):
        mat[size - 7 + i][8] = (fbits >> (14 - i)) & 1

    return mat


def qr_to_svg(text, fg="#1E2420", bg="#FFFFFF", quiet=4):
    mat = make_qr_matrix(text)
    n = len(mat)
    total = n + quiet * 2
    rects = [f'<rect width="{total}" height="{total}" fill="{bg}"/>']
    for r in range(n):
        for c in range(n):
            if mat[r][c]:
                rects.append(f'<rect x="{c + quiet}" y="{r + quiet}" width="1" height="1" fill="{fg}"/>')
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total} {total}" shape-rendering="crispEdges">'
        + "".join(rects)
        + "</svg>"
    )


def qr_to_png(text, scale=8, quiet=4, fg_rgb=(30, 36, 32), bg_rgb=(255, 255, 255)):
    mat = make_qr_matrix(text)
    n = len(mat)
    dim = (n + quiet * 2) * scale

    raw_rows = bytearray()
    bg_px = bytes(bg_rgb)
    fg_px = bytes(fg_rgb)
    empty_line = b"\x00" + bg_px * dim

    for _ in range(quiet * scale):
        raw_rows.extend(empty_line)
    for r in range(n):
        row_bytes = bytearray(b"\x00")
        row_bytes.extend(bg_px * (quiet * scale))
        for c in range(n):
            row_bytes.extend((fg_px if mat[r][c] else bg_px) * scale)
        row_bytes.extend(bg_px * (quiet * scale))
        for _ in range(scale):
            raw_rows.extend(row_bytes)
    for _ in range(quiet * scale):
        raw_rows.extend(empty_line)

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", dim, dim, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(bytes(raw_rows), 6))
        + chunk(b"IEND", b"")
    )
