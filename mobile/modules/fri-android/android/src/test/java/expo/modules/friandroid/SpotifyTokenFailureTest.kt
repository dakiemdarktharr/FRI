package expo.modules.friandroid
import org.junit.Test
import org.junit.Assert.assertEquals
import expo.modules.friandroid.SpotifyTokenFailure.*

class SpotifyTokenFailureTest {
 private fun refresh(status:Int,error:String?)=SpotifyTokenFailure.of(status,error,"refresh_token")
 @Test fun onlyARefusedRefreshTokenEndsTheSession(){for(status in listOf(400,401))assertEquals(REVOKED,refresh(status,"invalid_grant"))}
 @Test fun aRejectedAppKeepsTheSession(){for(status in listOf(400,401))for(error in listOf("invalid_client","unauthorized_client"))assertEquals(APP,refresh(status,error))}
 @Test fun unclearRepliesAndOutagesKeepTheSession(){for(status in listOf(400,401))for(error in listOf(null,"","invalid_request"))assertEquals(RETRY,refresh(status,error));for(status in listOf(403,500,503))assertEquals(RETRY,refresh(status,"invalid_grant"))}
 @Test fun aRefusedSignInCodeIsNotADeadSession(){assertEquals(SIGN_IN,SpotifyTokenFailure.of(400,"invalid_grant","authorization_code"))}
}
