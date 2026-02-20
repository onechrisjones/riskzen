<?php
/**
 * WebSocket Server Stub — Risk Zen
 *
 * TODO: Download Ratchet core files to /lib/ratchet/ and wire up:
 *   require __DIR__.'/lib/ratchet/IoServer.php';
 *   use Ratchet\Server\IoServer;
 *   use Ratchet\Http\HttpServer;
 *   use Ratchet\WebSocket\WsServer;
 *
 * For now, the game uses AJAX polling (setInterval in game.js).
 * This file is the future home of the real-time WebSocket server.
 *
 * To run (once Ratchet is installed):
 *   php websocket_server.php
 *   (or: screen -S ws php websocket_server.php)
 *
 * GameSocket class would:
 *   - Track connections per game PIN (rooms)
 *   - On message: parse JSON action, broadcast state to room
 *   - On close: mark player disconnected
 */

echo "WebSocket server not yet configured.\n";
echo "The game currently uses AJAX polling (every 1.5-3s).\n";
echo "To enable WebSockets, download Ratchet to /lib/ratchet/ and update this file.\n";
