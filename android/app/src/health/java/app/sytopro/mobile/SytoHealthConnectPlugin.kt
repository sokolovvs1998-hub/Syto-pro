package app.sytopro.mobile

import android.content.Intent
import android.os.Build
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.*
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.*
import org.json.JSONObject
import java.time.Duration
import java.time.Instant
import java.time.ZoneOffset
import java.time.ZoneId
import kotlin.reflect.KClass

@CapacitorPlugin(name = "SytoHealthConnect")
class SytoHealthConnectPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var launcher: ActivityResultLauncher<Set<String>>? = null
    private var pending: PluginCall? = null
    private val types: Map<String, KClass<out Record>> = mapOf(
        "steps" to StepsRecord::class, "distance" to DistanceRecord::class,
        "weight" to WeightRecord::class, "fat" to BodyFatRecord::class,
        "sleep" to SleepSessionRecord::class, "heart" to HeartRateRecord::class,
        "resting" to RestingHeartRateRecord::class,
        "hrv" to HeartRateVariabilityRmssdRecord::class,
        "active" to ActiveCaloriesBurnedRecord::class, "workout" to ExerciseSessionRecord::class
    )

    override fun load() {
        if (Build.VERSION.SDK_INT < 28) return
        launcher = activity.activityResultRegistry.register(
            "syto-health-read", PermissionController.createRequestPermissionResultContract()
        ) {
            val call = pending
            pending = null
            if (call != null) status(call)
        }
    }

    override fun handleOnDestroy() {
        launcher?.unregister()
        pending = null
        scope.cancel()
    }

    private fun availability(): Int = if (Build.VERSION.SDK_INT < 28)
        HealthConnectClient.SDK_UNAVAILABLE else HealthConnectClient.getSdkStatus(context)

    private fun permission(type: String) = HealthPermission.getReadPermission(types.getValue(type))
    private fun statusPayload(available: Boolean, granted: Set<String> = emptySet()) = JSObject()
        .put("available", available)
        .put("types", JSArray(types.keys.toList()))
        .put("granted", JSArray(types.keys.filter { available && permission(it) in granted }))
        .put("needsProvider", !available && availability() == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED)

    private fun chosen(call: PluginCall): Set<String> {
        val array = call.getArray("types") ?: return emptySet()
        return (0 until array.length()).mapNotNull { array.optString(it).takeIf(types::containsKey) }.toSet()
    }

    @PluginMethod
    fun status(call: PluginCall) = launch(call) {
        val available = availability() == HealthConnectClient.SDK_AVAILABLE
        call.resolve(statusPayload(available, if (available)
            HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions() else emptySet()))
    }

    @PluginMethod
    fun requestPermission(call: PluginCall) = launch(call) {
        val selected = chosen(call)
        val current = launcher
        if (selected.isEmpty() || current == null || availability() != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect недоступен", "unavailable")
            return@launch
        }
        if (pending != null) {
            call.reject("Запрос уже открыт", "busy")
            return@launch
        }
        pending = call
        try {
            current.launch(selected.map(::permission).toSet())
        } catch (failure: Exception) {
            pending = null
            throw failure
        }
    }

    @PluginMethod
    fun openSettings(call: PluginCall) = launch(call) {
        if (availability() != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect недоступен", "unavailable")
            return@launch
        }
        activity.startActivity(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS))
        call.resolve()
    }

    @PluginMethod
    fun read(call: PluginCall) = launch(call) {
        val selected = chosen(call)
        val from = call.getLong("from") ?: 0L
        val to = call.getLong("to") ?: 0L
        if (selected.isEmpty() || from < 0 || to > 4102444800000L || to <= from ||
            to - from > 367L * 86400000 || availability() != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Недоступный период или тип данных", "unavailable")
            return@launch
        }
        val client = HealthConnectClient.getOrCreate(context)
        val granted = client.permissionController.getGrantedPermissions()
        val records = JSArray()
        val skipped = JSArray()
        val limited = JSArray()
        val failed = JSArray()
        val range = TimeRangeFilter.between(Instant.ofEpochMilli(from), Instant.ofEpochMilli(to))
        // A large pulse stream must not discard sleep or step data. Commit only whole metrics.
        for (type in selected.sortedBy { if (it == "heart") 1 else 0 }) {
            if (permission(type) !in granted) { skipped.put(type); continue }
            try {
                val rows = withContext(Dispatchers.Default) {
                    readType(client, types.getValue(type), range).mapNotNull { serialize(type, it) }
                }
                if (records.length() + rows.size > 20000) limited.put(type)
                else rows.forEach { records.put(it) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: SecurityException) {
                throw e
            } catch (_: ImportLimit) {
                limited.put(type)
            } catch (_: Exception) {
                failed.put(type)
            }
        }
        // A revocation during this read invalidates the batch before anything reaches JavaScript.
        val currentGrants = client.permissionController.getGrantedPermissions()
        if (selected.any { permission(it) in granted && permission(it) !in currentGrants }) {
            call.reject("Доступ изменился", "permissions")
            return@launch
        }
        call.resolve(JSObject().put("records", records).put("skipped", skipped)
            .put("limited", limited).put("failed", failed))
    }

    private suspend fun <T : Record> readType(client: HealthConnectClient, type: KClass<T>, range: TimeRangeFilter): List<T> {
        val entries = mutableListOf<T>()
        var page: String? = null
        do {
            val result = client.readRecords(ReadRecordsRequest(type, range, pageSize = 1000, pageToken = page))
            entries.addAll(result.records)
            if (entries.size > 20000) throw ImportLimit()
            page = result.pageToken
        } while (page != null)
        return entries
    }

    private fun serialize(type: String, record: Record): JSObject? {
        fun row(value: Double, start: Instant, end: Instant = start, zone: ZoneOffset?, endZone: ZoneOffset? = zone,
                method: String = "sample", activity: String? = null): JSObject = JSObject()
            .put("type", type).put("sourceId", record.metadata.id)
            .put("origin", listOfNotNull(record.metadata.dataOrigin.packageName, record.metadata.device?.model)
                .joinToString(" · ").take(200))
            .put("start", start.toEpochMilli()).put("end", end.toEpochMilli())
            // Older Samsung Health records can omit zone offsets. Use the phone's
            // zone at each instant (including DST) and label it as an estimate.
            .put("offset", (zone ?: ZoneId.systemDefault().rules.getOffset(start)).totalSeconds / 60)
            .put("offsetEnd", (endZone ?: ZoneId.systemDefault().rules.getOffset(end)).totalSeconds / 60)
            .put("zone", if (zone == null || endZone == null) "Часовой пояс телефона (оценка)" else JSONObject.NULL)
            .put("updatedAt", record.metadata.lastModifiedTime.toEpochMilli())
            .put("value", value).put("method", method).put("activity", activity ?: JSONObject.NULL)
        return when (record) {
            is StepsRecord -> row(record.count.toDouble(), record.startTime, record.endTime, record.startZoneOffset, record.endZoneOffset)
            is DistanceRecord -> row(record.distance.inKilometers, record.startTime, record.endTime, record.startZoneOffset, record.endZoneOffset)
            is ActiveCaloriesBurnedRecord -> row(record.energy.inKilocalories, record.startTime, record.endTime, record.startZoneOffset, record.endZoneOffset)
            is WeightRecord -> row(record.weight.inKilograms, record.time, zone = record.zoneOffset)
            is BodyFatRecord -> row(record.percentage.value, record.time, zone = record.zoneOffset)
            is RestingHeartRateRecord -> row(record.beatsPerMinute.toDouble(), record.time, zone = record.zoneOffset)
            is HeartRateVariabilityRmssdRecord -> row(record.heartRateVariabilityMillis, record.time, zone = record.zoneOffset, method = "rmssd")
            is HeartRateRecord -> if (record.samples.isEmpty()) null else row(
                record.samples.map { it.beatsPerMinute }.average(), record.startTime, record.endTime,
                record.startZoneOffset, record.endZoneOffset, "interval-mean")
            is ExerciseSessionRecord -> row(Duration.between(record.startTime, record.endTime).toMillis() / 60000.0,
                record.startTime, record.endTime, record.startZoneOffset, record.endZoneOffset, "session", record.exerciseType.toString())
            is SleepSessionRecord -> {
                val stages = record.stages.filter { it.stage in setOf(2, 4, 5, 6) }.sortedBy { it.startTime }
                if (record.stages.isEmpty()) {
                    // A session window may include wakefulness. Never count it as measured sleep.
                    row(Duration.between(record.startTime, record.endTime).toMillis() / 3600000.0,
                        record.startTime, record.endTime, record.startZoneOffset, record.endZoneOffset, "session")
                } else if (stages.isEmpty() || stages.zipWithNext().any { (a,b) -> a.endTime > b.startTime }) null
                else {
                    val result = row(stages.sumOf { it.endTime.toEpochMilli() - it.startTime.toEpochMilli() } / 3600000.0,
                        record.startTime, record.endTime, record.startZoneOffset, record.endZoneOffset, "asleep")
                    val all = record.stages.sortedBy { it.startTime }
                    if (all.size <= 512 && all.all { it.startTime >= record.startTime && it.endTime <= record.endTime && it.endTime > it.startTime } &&
                        all.zipWithNext().none { (a,b) -> a.endTime > b.startTime }) {
                        val intervals = org.json.JSONArray()
                        all.forEach { stage ->
                            val kind = when (stage.stage) {
                                1, 3, 7 -> "awake"
                                2 -> "asleep"
                                4 -> "light"
                                5 -> "deep"
                                6 -> "rem"
                                else -> "unknown"
                            }
                            intervals.put(JSObject().put("start", stage.startTime.toEpochMilli())
                                .put("end", stage.endTime.toEpochMilli()).put("kind", kind))
                        }
                        result.put("sleepStages", intervals)
                    }
                    result
                }
            }
            else -> null
        }
    }

    private class ImportLimit : RuntimeException()
    private fun launch(call: PluginCall, block: suspend () -> Unit) {
        scope.launch {
            try { block() }
            catch (failure: CancellationException) { throw failure }
            catch (_: ImportLimit) { call.reject("Выберите более короткий период", "health-limit") }
            catch (_: SecurityException) { call.reject("Нет разрешения на чтение", "permissions") }
            catch (_: Exception) { call.reject("Health Connect не ответил", "provider-error") }
        }
    }
}
