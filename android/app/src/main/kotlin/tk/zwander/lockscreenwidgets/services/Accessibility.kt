package tk.zwander.lockscreenwidgets.services

import android.content.Intent
import com.fluvi.app.widget.orb.HeaderOrbBinding
import com.fluvi.wa.WaAmbientMaterial
import com.fluvi.wa.WaEntrance
import com.fluvi.wa.WaHideReason
import com.fluvi.wa.WaLockscreenService
import com.fluvi.wa.WaOrbWindow
import com.fluvi.wa.WaUnlockTrigger

/** Stable component name so an R49 update preserves the system's service setting. */
class Accessibility : WaLockscreenService() {
    private val binding by lazy { HeaderOrbBinding.get(this) }
    private val orb by lazy {
        WaOrbWindow(this, binding.host, binding::savePlacement, binding::widgetRevision)
    }
    private var stopObserving: (() -> Unit)? = null
    private var observedId: Int? = null

    override fun onServiceConnected() {
        binding.connected()
        orb.prepareStyles()
        super.onServiceConnected()
        stopObserving?.invoke()
        stopObserving = binding.observe {
            val id = binding.readyId()
            val changed = id != observedId
            observedId = id
            orbContentChanged(changed)
        }
    }

    override fun contentAvailable() = binding.readyId() != null

    override fun orbOwner() = orb.owner

    override fun addingOrb() = orb.addingOwner

    override fun hasOrbAttachment() = orb.hasAttachment

    override fun ownsOrbEvent(windowId: Int) = orb.ownsEvent(windowId)

    override fun permanentOrbRequested() = binding.permanentOrbEnabled

    override fun ambientMaterial() = binding.ambientMaterial()

    override fun ambientLayout(material: WaAmbientMaterial) = orb.ambientLayout(material)

    override fun ambientMask() = orb.ambientMask()

    override fun prepareOrb(episode: Long) {
        val id = binding.readyId() ?: return
        val info = try {
            binding.binding(id)
        } catch (_: RuntimeException) {
            null
        } ?: return
        orb.prepareWidget(session, episode, id, info, binding.sizeDp())
    }

    override fun showOrb(entrance: WaEntrance, animate: Boolean): Boolean {
        val authority = binding.authority
        val id = binding.readyId()
        val info = try {
            id?.let(binding::binding)
        } catch (_: RuntimeException) {
            null
        }
        if (id == null || info == null) {
            orb.rejectContent(entrance)
            return false
        }
        val dp = binding.sizeDp()
        val revision = binding.deliveryRevision
        return orb.show(entrance, id, info, dp, binding.placement(), animate, binding.style(dp)) {
            binding.authority == authority && binding.readyId() == id &&
                binding.sizeDp() == dp && binding.deliveryRevision == revision
        }
    }

    override fun hideOrb(reason: WaHideReason, unlock: WaUnlockTrigger?) = orb.hide(reason, unlock)

    override fun geometryChanged() {
        val dp = binding.sizeDp()
        orb.resize(dp, binding.style(dp))
    }

    override fun onUnbind(intent: Intent?): Boolean {
        stopObserving?.invoke()
        stopObserving = null
        observedId = null
        val result = super.onUnbind(intent)
        binding.syncService()
        return result
    }

    override fun onDestroy() {
        stopObserving?.invoke()
        stopObserving = null
        super.onDestroy()
    }
}
