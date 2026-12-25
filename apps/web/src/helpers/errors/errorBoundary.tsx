import axios from "axios";
import { showError } from "../../components/ErrorProvider/ErrorProvider";
import { getErrorDetails } from "./getErrorDetails";
import { getErrorMessage } from "./getErrorMessage";

export async function errorBoundary(toRun: Function, onError?: Function, blockError?: boolean) {
    try {
        await toRun();
    } catch (err) {
        if (typeof onError === 'function') {
            try {
                onError(err);
            } catch (_e) { }
        }

        // A request that the page itself stopped is not a failure
        if (!blockError && !axios.isCancel(err))
            showError(getErrorMessage(err), getErrorDetails(err));
    }
}
