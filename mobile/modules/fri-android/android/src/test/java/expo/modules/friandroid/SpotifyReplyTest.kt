package expo.modules.friandroid
import org.junit.Test
import org.junit.Assert.*
import java.io.ByteArrayInputStream
import java.io.InputStream

class SpotifyReplyTest {
 private fun slow(bytes:ByteArray)=object:InputStream(){private val source=ByteArrayInputStream(bytes);override fun read()=source.read();override fun read(b:ByteArray,off:Int,len:Int)=source.read(b,off,minOf(len,7))}
 @Test fun aReplyArrivingInPiecesIsReadWhole(){val bytes=ByteArray(20000){(it%251).toByte()};assertArrayEquals(bytes,readUpTo(slow(bytes),1024*1024));assertEquals(0,readUpTo(ByteArrayInputStream(ByteArray(0)),10).size)}
 @Test fun aLongReplyStopsAtTheLimit(){val bytes=ByteArray(20000){(it%251).toByte()};assertArrayEquals(bytes.copyOf(10001),readUpTo(slow(bytes),10001))}
}
