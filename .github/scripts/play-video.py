"""Records the courier's location sharing on an emulator (see .github/workflows/play-video.yml).

The log is public: it gets small pictures of the finished video (to check it without downloading), never the sign-in code.
"""
import base64, json, os, re, subprocess, sys, threading, time, urllib.error, urllib.request
import xml.etree.ElementTree as ET

PKG = "app.shaeen_adolt"
COURIER = "+998000000002"
CODE = os.environ["REVIEW_CODE"]
API = os.environ["API_URL"]


def adb(*args, check=True, binary=False):
    r = subprocess.run(["adb", *args], capture_output=True, timeout=60)
    if check and r.returncode:
        raise RuntimeError(f"adb {args[0]} failed: {r.stderr.decode()[-200:].replace(CODE, '****')}")
    return r.stdout if binary else r.stdout.decode(errors="replace")


def sh(cmd, check=True):
    return adb("shell", cmd, check=check)


def call(path, body=None, token=None):
    headers = {"Content-Type": "application/json", "User-Agent": "play-video"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(API + path, None if body is None else json.dumps(body).encode(), headers)
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def sign_in():
    for _ in range(8):
        try:
            call("/auth/otp/request", {"phone": COURIER})
            break
        except urllib.error.HTTPError as e:
            if e.code != 429 or "daily" in e.read().decode():  # ten codes a day
                raise
            time.sleep(12)  # one code a minute
    return call("/auth/otp/verify", {"phone": COURIER, "code": CODE})["token"]


def offline():
    token = sign_in()
    print("The courier is online:", call("/courier/online", {"online": False}, token)["online"])


def skip_orders(token):
    """The video is public, so no order (it shows an address) may come up: skip those waiting, as a courier would.
    The dispatcher offers a skipped order to the same courier again only after two minutes."""
    call("/courier/online", {"online": True}, token)
    try:
        quiet, skipped = 0, 0
        while quiet < 4:
            offers = call("/courier/offers", token=token)
            for o in offers:
                try:
                    call(f"/courier/orders/{o['id']}/decline", {}, token)
                    skipped += 1
                except urllib.error.HTTPError:
                    pass  # it has just run out
            quiet = 0 if offers else quiet + 1
            time.sleep(1)
    finally:
        call("/courier/online", {"online": False}, token)
    print("- waiting orders skipped:", skipped)


def no_orders():
    if find("Take order"):
        raise RuntimeError("an order is on screen: record again")


def nodes():
    for _ in range(6):
        sh("uiautomator dump /sdcard/ui.xml", check=False)
        try:
            return list(ET.fromstring(sh("cat /sdcard/ui.xml", check=False)).iter("node"))
        except ET.ParseError:
            time.sleep(1)
    return []


def find(pattern, ns=None):
    for n in ns if ns is not None else nodes():
        for key in ("text", "content-desc", "resource-id"):
            if re.fullmatch(pattern, n.get(key) or ""):
                x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds")))
                return (x1 + x2) // 2, (y1 + y2) // 2
    return None


def wait(pattern, seconds=60):
    end = time.time() + seconds
    while time.time() < end:
        at = find(pattern)
        if at:
            return at
        time.sleep(0.7)
    shown = [n.get("text") or n.get("content-desc") for n in nodes()]
    raise RuntimeError(f"'{pattern}' did not appear. On screen: {[re.sub(r'[0-9]', '#', s) for s in shown if s][:40]}")


def tap(pattern, seconds=60):
    x, y = wait(pattern, seconds)
    sh(f"input tap {x} {y}")


def hide_keyboard():
    """It lies over the buttons at the bottom, which the screen's description still lists."""
    for _ in range(4):
        if "mInputShown=true" not in sh("dumpsys input_method", check=False):
            return
        sh("input keyevent BACK")
        time.sleep(1.5)


def tap_until(pattern, expected, seconds=90):
    """A button can move just as it is tapped (the keyboard closing), so tap again until the next screen is there."""
    end = time.time() + seconds
    while time.time() < end:
        at = find(pattern)
        if at:
            sh(f"input tap {at[0]} {at[1]}")
        for _ in range(6):
            time.sleep(0.7)
            if find(expected):
                return
    wait(expected, 1)


def service():
    return "isForeground=true" in sh(f"dumpsys activity services {PKG}", check=False)


def until(what, test, seconds=40):
    end = time.time() + seconds
    while time.time() < end:
        if test():
            return print("-", what)
        time.sleep(1)
    raise RuntimeError(f"not so: {what}")


def drive():
    """The courier rides through Tashkent."""
    i = 0
    while True:
        adb("emu", "geo", "fix", f"{69.2797 + i * 0.00012:.5f}", f"{41.3111 + i * 0.00008:.5f}", check=False)
        i += 1
        time.sleep(2)


def picture(path, name):
    print(f"PICTURE {name} {base64.b64encode(open(path, 'rb').read()).decode()}")


def compose(source, captions, end, only=""):
    """The phone on the right, what happens on the left. `only`: ffmpeg filters for the source, each ending in a comma."""
    font = "/usr/share/fonts/truetype/dejavu/DejaVuSans"
    draw = [f"drawtext=fontfile={font}-Bold.ttf:text='Shaeen Adolt':fontsize=60:fontcolor=white:x=110:y=110",
            f"drawtext=fontfile={font}.ttf:text='FOREGROUND_SERVICE_LOCATION - user-initiated location sharing':fontsize=27:fontcolor=0xBFE3EE:x=110:y=195"]
    for i, (at, text) in enumerate(captions):
        stop = captions[i + 1][0] if i + 1 < len(captions) else end + 10
        for n, line in enumerate(text.split("\n")):  # one by one: drawtext draws a box for a line break
            if line:
                open(f"c{i}-{n}.txt", "w").write(line)
                draw.append(f"drawtext=fontfile={font}.ttf:textfile=c{i}-{n}.txt:expansion=none:fontsize=46:fontcolor=white:x=110:y={330 + n * 66}:enable='between(t,{0 if i == 0 else at:.2f},{stop - 0.01:.2f})'")
    graph = f"color=c=0x0F5B73:s=1920x1080:r=30[bg];[0:v]{only}fps=30,scale=-2:1020[p];[bg][p]overlay=x=W-w-190:y=30:shortest=1,{','.join(draw)}[v]"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", source, "-filter_complex", graph, "-map", "[v]", "-c:v", "libx264", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "courier-location.mp4"], check=True)
    seconds = float(subprocess.check_output("ffprobe -v error -show_entries format=duration -of csv=p=0 courier-location.mp4", shell=True))
    print(f"- video: {seconds:.0f} s, {os.path.getsize('courier-location.mp4') / 1e6:.1f} MB")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", "courier-location.mp4", "-vf", f"fps=20/{seconds:.2f},scale=560:-1,tile=4x5", "-frames:v", "1", "-q:v", "7", "sheet.jpg"], check=True)
    picture("sheet.jpg", "sheet")


def failed():
    open("fail.png", "wb").write(adb("exec-out", "screencap", "-p", binary=True))
    subprocess.run("ffmpeg -v error -y -i fail.png -vf scale=360:-1 -q:v 6 fail.jpg", shell=True, check=True)
    picture("fail.jpg", "fail")


def main():
    print("ABIs:", sh("getprop ro.product.cpu.abilist").strip())
    subprocess.run(["adb", "install", "app.apk"], check=True, timeout=240)
    sh(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS")
    sh("settings put secure location_mode 3")
    sh("settings put system screen_off_timeout 1800000")
    sh("settings put global heads_up_notifications_enabled 1")
    threading.Thread(target=drive, daemon=True).start()

    # Sign in, before the recording starts. A number gets one code a minute.
    token, asked = sign_in(), time.time()
    print("Start:", " ".join(sh(f"am start -W -a android.intent.action.VIEW -d zarifyfood://login {PKG}").split()))
    time.sleep(25)
    if not sh(f"pidof {PKG}", check=False).strip():
        print("CRASH", sh("logcat -b crash -d -t 60", check=False))
        print("CRASH", sh(f"logcat -d -t 4000 | grep -iE '{PKG}|AndroidRuntime|ReactNative|libndk|houdini' | grep -viE 'permission|dex2oat' | tail -40", check=False))
        raise RuntimeError("the app closed itself")
    tap("phone", 150)
    sh(f"input text {COURIER[4:]}")
    time.sleep(max(2, 63 - (time.time() - asked)))
    hide_keyboard()
    try:
        tap_until("Get code", "Enter the code")
    except RuntimeError:
        failed()  # before any code is typed
        raise
    time.sleep(2)
    sh(f"input text {CODE}")
    wait("Go online", 90)
    print("- signed in as the review courier")
    time.sleep(4)
    sh("input keyevent HOME")
    time.sleep(2)

    skip_orders(token)
    captions, t0 = [], 0.0
    sh("rm -f /sdcard/v.mp4", check=False)
    rec = subprocess.Popen(["adb", "shell", "screenrecord --size 720x1600 --bit-rate 8000000 --time-limit 175 /sdcard/v.mp4"])
    until("recording", lambda: sh("stat -c %s /sdcard/v.mp4", check=False).strip().isdigit(), 20)
    t0 = time.time()
    say = lambda text: captions.append((time.time() - t0, text))
    try:
        say("1. A courier opens the\nShaeen Adolt app.\n\nThey are offline: the app\ndoes not use their location.")
        time.sleep(3)
        sh(f"monkey -p {PKG} -c android.intent.category.LAUNCHER 1")
        wait("Go online")
        time.sleep(4)
        say("2. The courier taps\n\"Go online\" to start work.\n\nThis starts the location\nsharing. Only the courier\ncan start it.")
        time.sleep(2)
        tap("Go online")
        for _ in range(12):
            at = find("While using the app")
            if at:
                print("- Android asked for the location")
                time.sleep(3)
                sh(f"input tap {at[0]} {at[1]}")
                break
            if service():
                break
            time.sleep(0.7)
        for _ in range(4):  # Google's own question about location accuracy, if it comes up
            at = find("(?i)turn on|ok|got it")
            if at:
                sh(f"input tap {at[0]} {at[1]}")
            if service():
                break
            time.sleep(1)
        wait("Go offline")
        until("the location service runs in the foreground", service)
        no_orders()
        time.sleep(3)
        say("3. A notification shows that\nthe location is shared while\nthe courier is online.\n\nCustomers see the courier\ncoming, and nearby orders\nare offered first.")
        sh("cmd statusbar expand-notifications")
        wait("You're online", 30)
        print("- the notification is there")
        time.sleep(7)
        sh("cmd statusbar collapse")
        time.sleep(1)
        say("4. The courier switches to\nanother app, for example to\ncall someone.\n\nSharing goes on, so the\ncustomer still sees where\nthe order is.")
        sh("input keyevent HOME")
        time.sleep(2)
        sh("am start -a android.intent.action.DIAL")
        time.sleep(5)
        sh("cmd statusbar expand-notifications")
        wait("You're online", 30)
        until("it still runs with another app open", service)
        time.sleep(6)
        sh("cmd statusbar collapse")
        time.sleep(1)
        say("5. Back in the app, the\ncourier taps \"Go offline\".\n\nThe service stops and the\nlocation is no longer\nshared.")
        sh(f"monkey -p {PKG} -c android.intent.category.LAUNCHER 1")
        wait("Go offline")
        no_orders()
        time.sleep(2)
        tap_until("Go offline", "Go online")
        until("the location service has stopped", lambda: not service())
        time.sleep(4)
        say("6. The notification is gone.\nThe courier is offline.")
        sh("cmd statusbar expand-notifications")
        time.sleep(5)
        if find("You're online"):
            raise RuntimeError("the notification is still there")
        print("- the notification is gone")
        sh("cmd statusbar collapse")
        time.sleep(2)
    except Exception:
        failed()
        raise
    finally:
        sh("pkill -INT screenrecord", check=False)
        rec.wait(30)
    end = time.time() - t0
    time.sleep(2)
    adb("pull", "/sdcard/v.mp4", "raw.mp4")

    compose("raw.mp4", captions, end)


offline() if sys.argv[1:] == ["offline"] else main()
