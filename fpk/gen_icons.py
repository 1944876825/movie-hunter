from PIL import Image, ImageDraw

for s in [64, 256]:
    img = Image.new('RGBA', (s, s), (26, 26, 46, 255))
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([s//6, s//6, s-s//6, s-s//6], radius=s//8, fill=(74, 107, 255, 255))
    r = s // 5
    cx, cy = s//2, s//2
    draw.polygon([(cx-r//2, cy-r), (cx-r//2, cy+r), (cx+r, cy)], fill=(255, 255, 255, 255))
    img.save(f'fpk/ui/images/icon_{s}.png')
    print(f'Created icon_{s}.png')
