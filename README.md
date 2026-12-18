# Shadow Tag

A real-time browser hide-and-seek game for 2–8 players. The seeker uses an arcade tag beam. Each successful tag earns one point. Tagged hiders sit out until the next round.

## Run locally

Install Node.js 18 or newer, then open a terminal in this folder and run

```sh
npm start
```

Open http://localhost:3000. Create a room, then share its code with other players. On the same Wi-Fi, friends can open http://YOUR-COMPUTER-IP:3000 and enter the code. Your firewall must allow incoming connections on port 3000.

## Play

The host starts a round once at least two players have joined. The seeker clicks or taps a visible hider to tag them. Everyone moves with WASD, arrow keys, or the touch directional pad. Walls block movement and tags. Each round lasts 90 seconds or ends when all hiders are tagged. The next round rotates the seeker. Scores accumulate while players remain in the room.

## Publish on the web

Deploy this folder to a Node.js web hosting service using `npm start` as the start command. The server reads the hosting service's `PORT` environment variable, defaulting to 3000. Use the public HTTPS address supplied by the host to create and share rooms. Run one server instance because rooms are held in memory. Restarting the server clears rooms.
