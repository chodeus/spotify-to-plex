import axios from "axios";
import { showError } from "../../components/ErrorProvider/ErrorProvider";
import { getErrorMessage } from "./getErrorMessage";
import { getErrorStack } from "./getErrorStack";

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
            showError(getErrorMessage(err), getErrorStack(err));
    }
}
