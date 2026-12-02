package com.visualcorp.letopremote

import android.os.Handler
import android.os.Looper
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

data class DiscoveredLanBridge(
    val hostname: String,
    val printerName: String,
    val ip: String,
    val lanPort: Int,
    val version: String,
    val targetFound: Boolean = false
) {
    fun displayTitle(): String {
        val label = printerName.ifBlank { hostname }.ifBlank { ip }
        val ver = if (version.isNotBlank()) " v$version" else ""
        return "$label$ver · $ip:$lanPort"
    }
}

object LanDiscoveryClient {

    private const val DISCOVERY_PORT = 47822
    private const val DEFAULT_LAN_PORT = 47821
    private const val UDP_LISTEN_WINDOW_MS = 1200L
    private const val UDP_SOCKET_TIMEOUT_MS = 350
    private const val HTTP_SCAN_TIMEOUT_MS = 350L
    private const val DISCOVER_MESSAGE = "VC_DISCOVER"

    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    fun discover(
        lanPort: Int = DEFAULT_LAN_PORT,
        callback: (List<DiscoveredLanBridge>) -> Unit
    ) {
        executor.execute {
            val udpResults = discoverViaUdpBroadcast()
            val results = if (udpResults.isNotEmpty()) {
                udpResults
            } else {
                discoverViaSubnetHttpScan(lanPort)
            }
            val sorted = results.sortedBy { it.printerName.ifBlank { it.hostname }.lowercase() }
            mainHandler.post { callback(sorted) }
        }
    }

    private fun discoverViaUdpBroadcast(): List<DiscoveredLanBridge> {
        val found = LinkedHashMap<String, DiscoveredLanBridge>()
        var socket: DatagramSocket? = null
        try {
            socket = DatagramSocket().apply {
                broadcast = true
                soTimeout = UDP_SOCKET_TIMEOUT_MS
            }
            val payloadBytes = DISCOVER_MESSAGE.toByteArray(Charsets.UTF_8)
            val broadcastTargets = LinkedHashSet<InetAddress>().apply {
                try {
                    add(InetAddress.getByName("255.255.255.255"))
                } catch (_: Exception) {
                }
                for (localIp in findLocalSiteIpv4Addresses()) {
                    val octets = localIp.split('.')
                    if (octets.size == 4) {
                        try {
                            add(InetAddress.getByName("${octets[0]}.${octets[1]}.${octets[2]}.255"))
                        } catch (_: Exception) {
                        }
                    }
                }
            }

            for (addr in broadcastTargets) {
                try {
                    val packet = DatagramPacket(payloadBytes, payloadBytes.size, addr, DISCOVERY_PORT)
                    socket.send(packet)
                } catch (_: Exception) {
                }
            }

            val deadline = System.currentTimeMillis() + UDP_LISTEN_WINDOW_MS
            val recvBuf = ByteArray(4096)
            while (System.currentTimeMillis() < deadline) {
                val recvPacket = DatagramPacket(recvBuf, recvBuf.size)
                try {
                    socket.receive(recvPacket)
                    val raw = String(recvPacket.data, 0, recvPacket.length, Charsets.UTF_8).trim()
                    if (raw.isBlank()) continue
                    val json = JSONObject(raw)
                    if (json.optString("type", "") != "VC_BRIDGE") continue
                    val senderIp = recvPacket.address?.hostAddress?.trim().orEmpty()
                    val reportedIp = json.optString("ip", "").trim().ifBlank { senderIp }
                    val ip = senderIp.ifBlank { reportedIp }
                    if (ip.isBlank()) continue
                    val port = json.optInt("lanPort", DEFAULT_LAN_PORT).takeIf { it in 1024..65535 } ?: DEFAULT_LAN_PORT
                    val bridge = DiscoveredLanBridge(
                        hostname = json.optString("hostname", "").trim(),
                        printerName = json.optString("printerName", "").trim(),
                        ip = ip,
                        lanPort = port,
                        version = json.optString("version", "").trim()
                    )
                    found["$ip:$port"] = bridge
                } catch (_: SocketTimeoutException) {
                    // Continue polling until deadline
                } catch (_: Exception) {
                }
            }
        } catch (_: Exception) {
        } finally {
            try {
                socket?.close()
            } catch (_: Exception) {
            }
        }
        return found.values.toList()
    }

    private fun discoverViaSubnetHttpScan(lanPort: Int): List<DiscoveredLanBridge> {
        val localIps = findLocalSiteIpv4Addresses()
        val primaryIp = localIps.firstOrNull() ?: return emptyList()
        val octets = primaryIp.split('.')
        if (octets.size != 4) return emptyList()
        val subnetPrefix = "${octets[0]}.${octets[1]}.${octets[2]}"
        val selfOctet = octets[3].toIntOrNull()

        val httpClient = OkHttpClient.Builder()
            .connectTimeout(HTTP_SCAN_TIMEOUT_MS, TimeUnit.MILLISECONDS)
            .readTimeout(HTTP_SCAN_TIMEOUT_MS, TimeUnit.MILLISECONDS)
            .writeTimeout(HTTP_SCAN_TIMEOUT_MS, TimeUnit.MILLISECONDS)
            .retryOnConnectionFailure(false)
            .build()

        val scanPool = Executors.newFixedThreadPool(24)
        val found = LinkedHashMap<String, DiscoveredLanBridge>()
        try {
            val tasks = (1..254)
                .filter { it != selfOctet }
                .map { hostOctet ->
                    Callable<DiscoveredLanBridge?> {
                        val candidateIp = "$subnetPrefix.$hostOctet"
                        val url = "http://$candidateIp:$lanPort/api/health"
                        try {
                            val req = Request.Builder()
                                .url(url)
                                .get()
                                .header("Accept", "application/json")
                                .build()
                            httpClient.newCall(req).execute().use { response ->
                                if (!response.isSuccessful) return@Callable null
                                val body = response.body?.string().orEmpty()
                                val json = JSONObject(body)
                                if (!json.optBoolean("ok", false)) return@Callable null
                                DiscoveredLanBridge(
                                    hostname = json.optString("hostname", "").trim(),
                                    printerName = json.optString("printerName", "").trim(),
                                    ip = candidateIp,
                                    lanPort = json.optInt("lanPort", lanPort),
                                    version = json.optString("appVersion", "").trim(),
                                    targetFound = json.optBoolean("targetFound", false)
                                )
                            }
                        } catch (_: Exception) {
                            null
                        }
                    }
                }
            val futures = scanPool.invokeAll(tasks, 5, TimeUnit.SECONDS)
            for (future in futures) {
                try {
                    val item = future.get()
                    if (item != null) {
                        found["${item.ip}:${item.lanPort}"] = item
                    }
                } catch (_: Exception) {
                }
            }
        } catch (_: Exception) {
        } finally {
            scanPool.shutdownNow()
            httpClient.dispatcher.executorService.shutdown()
            httpClient.connectionPool.evictAll()
        }
        return found.values.toList()
    }

    private fun findLocalSiteIpv4Addresses(): List<String> {
        val result = mutableListOf<String>()
        try {
            val interfaces = NetworkInterface.getNetworkInterfaces() ?: return emptyList()
            for (iface in interfaces) {
                if (!iface.isUp || iface.isLoopback) continue
                val addrs = iface.inetAddresses ?: continue
                for (addr in addrs) {
                    if (addr is Inet4Address && !addr.isLoopbackAddress && addr.isSiteLocalAddress) {
                        val ip = addr.hostAddress?.trim().orEmpty()
                        if (ip.isNotBlank() && ip !in result) {
                            result.add(ip)
                        }
                    }
                }
            }
        } catch (_: Exception) {
        }
        return result
    }
}
