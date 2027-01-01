package expo.modules.friandroid

import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class WidgetEditorRecreationTest {
  @Test fun savingAgainAfterRecreationUpdatesTheSamePreset() {
    // Room belongs to Robolectric's isolated application. No launcher or installed widgets.
    val repo = FriRepository(ApplicationProvider.getApplicationContext())
    val editor = FriWidgetEditorActivity::class.java
    val preset = editor.getDeclaredField("presetId").apply { isAccessible = true }
    ActivityScenario.launch(editor).use { scenario ->
      // Exercise the same repository write and assignment as Save preset.
      fun save(name: String) {
        scenario.onActivity { activity ->
          val id = preset.get(activity) as String?
          val result = runBlocking(Dispatchers.IO) {
            repo.savePreset(id, name, "today_agenda", WidgetSettings())
          }
          preset.set(activity, result.id)
        }
      }
      save("First")
      val first = runBlocking(Dispatchers.IO) { repo.dao.presets().single() }
      scenario.recreate()
      save("Revised")
      val rows = runBlocking(Dispatchers.IO) { repo.dao.presets() }
      assertEquals("Saving after recreation must not insert a second preset", 1, rows.size)
      assertEquals(first.id, rows.single().id)
      assertEquals("Revised", rows.single().name)
      assertEquals(2, rows.single().version)
    }
  }
}
